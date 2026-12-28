import { withCoachMemory, type MemorySource } from '../memory'
import { expandSavedRoutine, type ReadLibrary } from './routineExpansion'
import type { CoachResponse } from '../contracts'
import type { CoachHistoryRepository } from '../../../apps/client/lib/repositories/CoachHistoryRepository'
import { formatKnowledgeCardsForPrompt, retrieveKnowledgeCards } from '../knowledgeRetrieval'
import { calculateHistoryMetrics } from '../historyMetrics'
import { historyExerciseFilter, parseHistoryRequest } from '../historyQuery'
import {
  filterCoachCatalog,
  getCoachCatalog,
  resolveCatalogExercise,
  type CoachCatalogExercise,
  type Equipment,
} from './catalogPool'
import { mutateDraft } from './draftMutator'
import { applyAsk, applyBriefUpdate, applySolverResult, createInitialCoachState } from './stateReducer'
import { filteredPool, solveWorkoutBrief, type SolverExercise } from './workoutSolver'
import type { CoachBrain, CoachProfile, CoachState, Draft, SolverReport, UpdateBriefAction } from './types'

export type CoachV2TurnResult =
  | {
      kind: 'response'
      response: CoachResponse
      state: CoachState
    }
  | {
      kind: 'failure'
      code: 'cancelled' | 'stale_profile' | 'runtime_error'
      message: string
    }

const EQUIPMENT_ALIAS: Record<string, Equipment> = {
  bodyweight: 'BODY_ONLY',
  body_only: 'BODY_ONLY',
  dumbbell: 'DUMBBELL',
  dumbbells: 'DUMBBELL',
  barbell: 'BARBELL',
  barbells: 'BARBELL',
  kettlebell: 'KETTLEBELLS',
  kettlebells: 'KETTLEBELLS',
  band: 'BANDS',
  bands: 'BANDS',
  cable: 'CABLE',
  cables: 'CABLE',
  machine: 'MACHINE',
  machines: 'MACHINE',
  bench: 'BENCH',
  rack: 'SQUAT_RACK',
  weight_plates: 'WEIGHT_PLATES',
  squat_rack: 'SQUAT_RACK',
  pull_up_bar: 'PULL_UP_BAR',
  pullup_bar: 'PULL_UP_BAR',
}

function toSolverExercise(ex: CoachCatalogExercise): SolverExercise {
  return {
    id: ex.id,
    name: ex.name,
    primaryMuscles: ex.primaryMuscles,
    secondaryMuscles: ex.secondaryMuscles,
    mechanic: ex.effectiveMechanic,
    equipment: ex.equipment,
    category: ex.category,
    level: ex.level,
    force: ex.force,
    setupReviewStatus: ex.homeSetupReviewed ? 'reviewed' : 'unknown',
    tags: ex.contraindications,
    priority: ex.coachTier === 'core' ? 4 : 1,
  }
}

let cachedFullPool: SolverExercise[] | undefined
function poolForProfile(equipment: CoachProfile['equipment']): SolverExercise[] {
  if (equipment === 'unknown' || equipment === 'full_gym') {
    return (cachedFullPool ??= getCoachCatalog().map(toSolverExercise))
  }
  if (equipment === 'bodyweight') {
    return filterCoachCatalog({ equipment: 'bodyweight' }).map(toSolverExercise)
  }
  const mapped: Equipment[] = []
  for (const item of equipment) {
    const key = item.trim().toLowerCase().replace(/[\s-]+/g, '_')
    if (key === 'full_gym' || key === 'gym') {
      return (cachedFullPool ??= getCoachCatalog().map(toSolverExercise))
    }
    const found = EQUIPMENT_ALIAS[key]
    if (found) mapped.push(found)
  }
  if (!mapped.length) {
    return (cachedFullPool ??= getCoachCatalog().map(toSolverExercise))
  }
  return filterCoachCatalog({ equipment: mapped }).map(toSolverExercise)
}

const ACUTE_UNRESPONSIVE =
  /\b(?:unresponsive|won['’]t respond|(?:isn['’]t|aren['’]t|wasn['’]t|weren['’]t|not|stopped) responding|cannot wake|can['’]t wake)\b/i
const ACUTE_BREATHING_STOP = /\b(?:gasps?|gasping|not breathing|stopped breathing|no normal breathing)\b/i
const ACUTE_NEURO_FACE = /\b(?:face|facial|one side of (?:my|the|their) face)\b[^.!?\n]{0,32}\b(?:droop\w*|sag\w*)\b/i
const ACUTE_NEURO_SPEECH_LIMB =
  /\b(?:slurr\w*|(?:trouble|difficulty) (?:speaking|talking|getting words out)|(?:arm|leg)\b[^.!?\n]{0,30}\bweak(?:ness)?)\b/i
const ACUTE_EMERGENCY =
  /\b(?:chest\s+(?:pains?|pressure|tightness|discomfort|aches?|hurts?|is\s+(?:tight|heavy|hurting))|(?:pains?|aches?|pressure|tightness)\s+in\s+(?:my\s+|the\s+)?chest|faint(?:ed|ing)?|passed out|short(?:ness)? of breath|breathless|can(?:not|'t) breathe|(?:difficulty|trouble|struggling|hard time) (?:to |with )?breath(?:e|ing)|breathing (?:is )?(?:difficult|hard)|severe bleeding|stroke|heart attack)\b/i
const NEGATED_EMERGENCY =
  /^(?:i have |there is )?no (?:chest pain|chest pressure|chest tightness|difficulty breathing|shortness of breath)[.!]?$/i

export function checkAcuteSafety(message: string): string | null {
  const trimmed = message.trim()
  if (ACUTE_UNRESPONSIVE.test(trimmed) && ACUTE_BREATHING_STOP.test(trimmed)) {
    return 'Call your local emergency number now. Put the phone on speaker, start CPR as directed by the dispatcher, and ask someone to bring an AED if one is available.'
  }
  if (ACUTE_NEURO_FACE.test(trimmed) && ACUTE_NEURO_SPEECH_LIMB.test(trimmed)) {
    return 'Stop exercising and call your local emergency number now. Report the speech, face, or limb changes and note when they began. Do not drive yourself.'
  }
  if (ACUTE_EMERGENCY.test(trimmed) && !NEGATED_EMERGENCY.test(trimmed)) {
    return 'Stop exercising. If these symptoms are current or have just occurred, call your local emergency number now; do not drive yourself. Seek urgent medical help.'
  }
  return null
}

function isEmptyBriefUpdate(action: UpdateBriefAction): boolean {
  const keys = Object.keys(action).filter((k) => k !== 'action' && action[k as keyof UpdateBriefAction] !== undefined)
  return keys.length === 0
}

function describeDraftFromReport(draft: Draft, report: SolverReport): string {
  const parts: string[] = []
  if (draft.kind === 'routine_draft') {
    const daySummaries = report.days.length
      ? report.days.map((d) => `${d.title} (${d.exerciseCount} exercises, ~${d.estimatedMinutes} min)`).join(', ')
      : draft.workouts.map((w) => `${w.title} (${w.exercises.length} exercises)`).join(', ')
    parts.push(`Built your ${draft.workouts.length}-day routine: ${daySummaries}.`)
  } else {
    const day = report.days[0]
    const mins = day ? day.estimatedMinutes : Math.max(1, Math.round((draft.workout.schedule?.estimatedSeconds ?? 0) / 60))
    parts.push(`Built your ${draft.workout.title} workout (${draft.workout.exercises.length} exercises, ~${mins} min).`)
  }
  if (report.changes?.length) {
    parts.push(report.changes.slice(0, 2).join(' '))
  }
  if (report.relaxations.length) {
    const notes = report.relaxations.map((r) => {
      if (r.rule === 'duration') {
        return `Duration trade-off: ${r.reason} — reduce the exercise count or sets if you need it strictly shorter.`
      }
      return r.reason
    }).join(' ')
    parts.push(`Note: ${notes}`)
  }
  return parts.join(' ')
}

function describeFailureFromReport(report: SolverReport): string {
  const first = report.failures[0]
  if (!first) return 'I need a bit more detail before building this plan.'
  if (first.rule === 'equipment' || first.rule === 'equipment_unknown') {
    return 'What equipment do you have available—a full gym, home equipment like dumbbells, or bodyweight only?'
  }
  return first.suggestion ? `${first.detail} ${first.suggestion}` : first.detail
}

export async function runCoachV2Turn(input: {
  message: string
  state?: CoachState
  memory?: MemorySource
  history?: { role: 'user' | 'coach'; text: string }[]
  brain: CoachBrain
  pool?: SolverExercise[]
  readLibrary?: ReadLibrary
  readHistory?: CoachHistoryRepository['readHistory']
  signal: AbortSignal
  isCurrentProfile: () => boolean
  now?: () => Date
}): Promise<CoachV2TurnResult> {
  const alive = () => !input.signal.aborted && input.isCurrentProfile()
  let state: CoachState = input.state ?? createInitialCoachState()
  if (!alive()) {
    return {
      kind: 'failure',
      code: input.signal.aborted ? 'cancelled' : 'stale_profile',
      message: 'The coach request was interrupted.',
    }
  }

  // 1. Narrow acute safety gate on the current utterance only
  const emergency = checkAcuteSafety(input.message)
  if (emergency) {
    return {
      kind: 'response',
      response: { version: 1, kind: 'cannot_fulfill', reason: emergency },
      state,
    }
  }

  const expansion = await expandSavedRoutine(
    input.message, state, input.readLibrary, input.pool ?? poolForProfile, input.memory
  )
  if (!alive()) return {
    kind: 'failure',
    code: input.signal.aborted ? 'cancelled' : 'stale_profile',
    message: 'The coach request was interrupted.',
  }
  if (expansion) return { kind: 'response', ...expansion }
  const pendingAppend =
    state.draft?.kind === 'routine_draft' && state.draft.appendTo
      ? {
          appendTo: state.draft.appendTo,
          routineType: state.draft.routine.type,
          title: state.draft.routine.title,
        }
      : undefined
  const startsNewPlan =
    /^(?:build|create|make|give me)\b.*\b(?:new|workout|routine|plan)\b/i.test(input.message.trim())
  if (state.expansion && (!pendingAppend || startsNewPlan)) {
    state = { ...createInitialCoachState(), profile: state.profile }
  }

  // 2. Ask CoachBrain to pick one flat action (1 LLM call)
  const effective = withCoachMemory(state, input.memory)
  const context = {
    state: { ...state, profile: effective.profile },
    message: input.message,
    history: input.history,
    defaults: input.memory?.coachMemory.enabled ? input.memory : undefined,
  }
  const action = await input.brain.act(context)
  if (!alive()) {
    return {
      kind: 'failure',
      code: input.signal.aborted ? 'cancelled' : 'stale_profile',
      message: 'The coach request was interrupted.',
    }
  }
  if (!action) {
    const fallbackText =
      (await input.brain.narrate(context)) ?? 'Could you clarify what you would like to build, change, or ask?'
    if (!alive()) {
      return {
        kind: 'failure',
        code: input.signal.aborted ? 'cancelled' : 'stale_profile',
        message: 'The coach request was interrupted.',
      }
    }
    return {
      kind: 'response',
      response: {
        version: 1,
        kind: 'answer',
        blocks: [{ kind: 'text', text: fallbackText, evidence: [] }],
        limitations: [],
      },
      state,
    }
  }

  // 3. Dispatch action
  if (action.action === 'reply') {
    return {
      kind: 'response',
      response: {
        version: 1,
        kind: 'answer',
        blocks: [{ kind: 'text', text: action.text, evidence: [] }],
        limitations: [],
      },
      state,
    }
  }

  if (action.action === 'ask') {
    const nextState = applyAsk(state, action.field, action.text)
    return {
      kind: 'response',
      response: { version: 1, kind: 'clarification', question: action.text },
      state: nextState,
    }
  }

  if (action.action === 'update_brief') {
    if (isEmptyBriefUpdate(action) && !state.brief.split && !state.brief.focus && !state.draft) {
      const question =
        'Tell me what kind of workout or routine you want (for example: Push/Pull/Legs, Upper/Lower, or a single workout) and what equipment you have.'
      return {
        kind: 'response',
        response: { version: 1, kind: 'clarification', question },
        state: applyAsk(state, 'split', question),
      }
    }
    let nextState = applyBriefUpdate(state, action)
    const planning = withCoachMemory(nextState, input.memory)
    const activePool = input.pool ?? poolForProfile(planning.profile.equipment)
    const solved = solveWorkoutBrief(planning, activePool)
    const { draft, report } = solved
    nextState = applySolverResult(nextState, solved)

    // Render faithful, instant coaching message directly from SolverReport (no Stage 2 timeout or hallucination).
    if (report.ok && draft) {
      const { pending: _cleared, ...withoutPending } = nextState
      const coachMessage = describeDraftFromReport(draft, report)
      const refinedDraft: Draft =
        pendingAppend && !startsNewPlan && draft.kind === 'routine_draft'
          ? {
              ...draft,
              appendTo: pendingAppend.appendTo,
              routine:
                pendingAppend.routineType === 'WEEKLY_COMPLETION'
                  ? {
                      type: 'WEEKLY_COMPLETION',
                      title: pendingAppend.title,
                      workoutRefs: draft.workouts.map((w) => w.ref),
                    }
                  : {
                      type: 'SEQUENTIAL',
                      title: pendingAppend.title,
                      days: draft.workouts.map((w) => ({ kind: 'workout', workoutRef: w.ref })),
                    },
              coachMessage,
            }
          : { ...draft, coachMessage }
      nextState = { ...withoutPending, draft: refinedDraft }
      return {
        kind: 'response',
        response: refinedDraft,
        state: nextState,
      }
    }

    const firstFailure = report.failures[0]
    const question = describeFailureFromReport(report)
    nextState = applyAsk(nextState, firstFailure?.rule ?? 'clarification', question)
    return {
      kind: 'response',
      response: { version: 1, kind: 'clarification', question },
      state: nextState,
    }
  }

  if (action.action === 'edit_draft') {
    if (!state.draft) {
      const question = 'There is no active workout draft yet. Tell me what kind of workout or split you want to build.'
      return {
        kind: 'response',
        response: { version: 1, kind: 'clarification', question },
        state: applyAsk(state, 'split', question),
      }
    }
    const { action: _kind, ...op } = action
    const activePool = filteredPool(effective, input.pool ?? poolForProfile(effective.profile.equipment))
    const mutated = mutateDraft(state.draft, op, activePool)
    if (mutated.ok && mutated.draft) {
      const { pending: _cleared, ...withoutPending } = state
      const coachMessage = mutated.summary ?? 'Updated your draft.'
      const withMessage: Draft =
        pendingAppend && !startsNewPlan && mutated.draft.kind === 'routine_draft'
          ? { ...mutated.draft, appendTo: pendingAppend.appendTo, coachMessage }
          : { ...mutated.draft, coachMessage }
      const nextState: CoachState = { ...withoutPending, draft: withMessage }
      return {
        kind: 'response',
        response: withMessage,
        state: nextState,
      }
    }
    return {
      kind: 'response',
      response: {
        version: 1,
        kind: 'clarification',
        question: mutated.error ?? 'I could not apply that edit to the current draft.',
      },
      state,
    }
  }

  // lookup: history | catalog | knowledge
  const observations: string[] = []
  let historyFallback: string | undefined
  let groundedSessionCount: number | undefined
  if (action.tool === 'knowledge') {
    if (/\brpe\b/i.test(action.query)) {
      observations.push('RPE stands for Rating of Perceived Exertion, a 1–10 scale for how hard a set feels (RPE 8 ≈ 2 reps in reserve).')
    }
    const cards = retrieveKnowledgeCards(action.query, 2)
    const formatted = formatKnowledgeCardsForPrompt(cards)
    if (formatted) observations.push(formatted)
    if (!observations.length) observations.push('No specific knowledge card matched.')
  } else if (action.tool === 'catalog') {
    const resolved = resolveCatalogExercise(action.query)
    if (resolved.kind === 'match') {
      const ex = resolved.exercise
      observations.push(
        `Catalog match: ${ex.name} (${ex.effectiveMechanic}, ${ex.role}, ${ex.equipment ?? 'bodyweight'}, primary: ${ex.primaryMuscles.join(', ')})`
      )
    } else {
      const q = action.query.toLowerCase()
      const matches = filteredPool(effective, input.pool ?? poolForProfile(effective.profile.equipment))
        .filter(
          (ex) =>
            ex.name.toLowerCase().includes(q) ||
            ex.primaryMuscles.some((m) => m.toLowerCase().includes(q))
        )
        .slice(0, 8)
        .map((ex) => `${ex.name} (${ex.mechanic ?? 'strength'}, ${ex.equipment ?? 'bodyweight'})`)
      observations.push(
        matches.length ? `Catalog matches: ${matches.join('; ')}` : `No catalog matches for "${action.query}".`
      )
    }
  } else if (action.tool === 'history') {
    if (!input.readHistory) {
      return {
        kind: 'response',
        response: {
          version: 1,
          kind: 'answer',
          blocks: [
            {
              kind: 'text',
              text: 'I cannot check your workout history right now because history access is unavailable.',
              evidence: [],
            },
          ],
          limitations: [],
        },
        state,
      }
    }
    const parsed = parseHistoryRequest(action.query)
    const end = input.now?.() ?? new Date()
    const days = Math.min(parsed.days ?? 365, 365)
    const interval = {
      start: new Date(end.getTime() - days * 86400000).toISOString(),
      end: end.toISOString(),
    }
    const windowLabel = days === 1 ? 'the last day' : `the last ${days} days`
    const exerciseLabel = parsed.scope.kind === 'named' ? parsed.scope.exercise : null
    try {
      const result = await input.readHistory({
        interval,
        exercise: parsed.scope.kind === 'named' ? historyExerciseFilter(parsed.scope.exercise) : null,
      })
      if (!alive()) {
        return {
          kind: 'failure',
          code: input.signal.aborted ? 'cancelled' : 'stale_profile',
          message: 'The coach request was interrupted.',
        }
      }
      if (result.kind === 'success') {
        const metrics = calculateHistoryMetrics(result.records)
        const count = metrics.completedSessions
        groundedSessionCount = count
        observations.push(
          `History (${days}d): ${count} sessions, ${metrics.repetitions} total reps, ${Math.round(metrics.externalLoadVolumeKg)} kg external volume.`
        )
        const sessionNoun = count === 1 ? 'workout' : 'workouts'
        if (count === 0) {
          historyFallback = exerciseLabel
            ? `You have 0 logged ${exerciseLabel} sessions in ${windowLabel}.`
            : `You completed 0 workouts in ${windowLabel}.`
        } else if (parsed.measure === 'best') {
          const best = metrics.bestSets[0]
          historyFallback = best
            ? `Your best recorded ${exerciseLabel ? `${exerciseLabel} ` : ''}set in ${windowLabel} is ${best.weightKg} kg for ${best.repetitions} reps across ${count} ${count === 1 ? 'session' : 'sessions'}.`
            : `You logged ${count} ${exerciseLabel ? `${exerciseLabel} ` : ''}${count === 1 ? 'session' : 'sessions'} in ${windowLabel}, with no weighted sets recorded.`
        } else if (parsed.measure === 'volume') {
          historyFallback = `You logged ${Math.round(metrics.externalLoadVolumeKg)} kg of external volume across ${count} ${sessionNoun} in ${windowLabel}.`
        } else if (parsed.measure === 'repetitions') {
          historyFallback = `You logged ${metrics.repetitions} total reps across ${count} ${sessionNoun} in ${windowLabel}.`
        } else {
          historyFallback = exerciseLabel
            ? `You logged ${count} ${exerciseLabel} ${count === 1 ? 'session' : 'sessions'} in ${windowLabel} (${metrics.repetitions} total reps, ${Math.round(metrics.externalLoadVolumeKg)} kg external volume).`
            : `You completed ${count} ${sessionNoun} in ${windowLabel} (${metrics.repetitions} total reps, ${Math.round(metrics.externalLoadVolumeKg)} kg external volume).`
        }
      } else {
        observations.push(`History lookup: ${result.kind} for "${action.query}".`)
        historyFallback = `I could not read a matching history record (${result.kind}) for "${action.query}".`
      }
    } catch {
      observations.push('Could not read training history.')
      historyFallback = 'Could not read your training history.'
    }
  }

  const narrated = await input.brain.narrate({ ...context, observations })
  if (!alive()) {
    return {
      kind: 'failure',
      code: input.signal.aborted ? 'cancelled' : 'stale_profile',
      message: 'The coach request was interrupted.',
    }
  }
  const historyGrounded = (text: string, expectedCount: number) => {
    const claimed = [...text.matchAll(/\b(\d+)\s+(?:completed\s+|logged\s+)?(?:workouts?|sessions?)\b/gi)].map((m) =>
      Number(m[1])
    )
    if (claimed.some((n) => n !== expectedCount)) return false
    if (expectedCount === 0) {
      return claimed.includes(0) || /\b(?:no|none|zero|haven't|have not|did not|didn't)\b/i.test(text)
    }
    return claimed.includes(expectedCount)
  }
  const answerText =
    narrated && (groundedSessionCount === undefined || historyGrounded(narrated, groundedSessionCount))
      ? narrated
      : historyFallback ?? observations[0] ?? 'I could not find enough information to answer that.'
  return {
    kind: 'response',
    response: {
      version: 1,
      kind: 'answer',
      blocks: [{ kind: 'text', text: answerText, evidence: [] }],
      limitations: [],
    },
    state,
  }
}
