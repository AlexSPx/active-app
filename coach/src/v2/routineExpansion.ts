import { withCoachMemory, type MemorySource } from '../memory'
import type { CoachLibraryRepository } from '../../../apps/client/lib/repositories/CoachLibraryRepository'
import type { CoachResponse } from '../contracts'
import { createInitialCoachState } from './stateReducer'
import type { CoachState, DayFocus } from './types'
import { solveWorkoutBrief, validateDraftAgainstState, type SolverExercise } from './workoutSolver'

export type ReadLibrary = CoachLibraryRepository['read']
type Turn = { response: CoachResponse; state: CoachState }

const normalize = (message: string) =>
  message
    .split('\nUser-supplied context: ')[0]
    .trim()
    .toLowerCase()
    .replace(/[.!?]+$/, '')
    .replace(/\s+/g, ' ')
    .replace(/\b(one|two|three|four|five|six|seven)\b/g, (word) =>
      String(['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven'].indexOf(word))
    )

const cancel = /^(?:cancel|never mind|nevermind|start over|no)$/
const append = /\b(?:add(?:ing)?|append(?:ing)?|extend|expand)\b/
const extraDays = /\b(\d+) (?:more |mors |extra |additional )?days?\b/
const current = /\b(?:active|current) routine\b/
const focusPattern =
  /\b(push|pull|legs?|upper(?:[ -]body)?|lower(?:[ -]body)?|full[ -]body)\b(?![- ]ups?\b)/g

function requestedDays(text: string): DayFocus[] {
  // Read the day list separately from exercise instructions and the routine's name.
  const clause = text
    .replace(/^(?:expand|extend) .*? routine (?:by |with )?/, '')
    .split(/[.!?;]|\b(?:with|including|using|where|featuring)\b/)[0]
    .replace(/^.*?\b(?:adding|add|append|appending)\b/, '')
    .split(/\b(?:to|into) (?:my |the )?/)[0]
  return Array.from(clause.matchAll(focusPattern), ([name]): DayFocus => {
    if (name.startsWith('full')) return 'full_body'
    if (name.startsWith('leg')) return 'legs'
    if (name.startsWith('upper')) return 'upper'
    if (name.startsWith('lower')) return 'lower'
    return name === 'push' ? 'push' : 'pull'
  })
}

export function isExpansionRequest(message: string, state?: CoachState) {
  const text = normalize(message)
  if (
    /^(?:build|create|make|give me)\b.*\b(?:new|workout|routine|plan)\b/.test(text) &&
    !append.test(text)
  )
    return false
  if (state?.expansion) {
    if (cancel.test(text)) return true
    if (
      /^(?:show|list|what is|which is|rename|remove|delete|move|replace|swap)\b/.test(text) &&
      !append.test(text)
    )
      return false
    if (
      !state.expansion.targetId ||
      /\b(?:days?|push|pull|legs?|upper|lower|full[ -]body|gym|bodyweight|dumbbells?|equipment|add|append|routine|both|yes|no|total)\b|^\d+$/.test(
        text
      )
    )
      return true
  }
  const focuses = requestedDays(text)
  return (
    append.test(text) &&
    (/\b(?:expand|extend)\b.*\b(?:routine|ppl)\b/.test(text) ||
      ((extraDays.test(text) ||
        (focuses.length > 0 && /\bdays?\b/.test(text)) ||
        focuses.length > 1) &&
        /\b(?:routine|ppl|it|more|mors|extra|additional)\b/.test(text)))
  )
}

const military = 'local:exercise:Standing_Military_Press'
const bench = 'local:exercise:Barbell_Bench_Press_-_Medium_Grip'

export async function expandSavedRoutine(
  message: string,
  prior: CoachState,
  readLibrary?: ReadLibrary,
  source?: SolverExercise[] | ((equipment: CoachState['profile']['equipment']) => SolverExercise[]),
  memory?: MemorySource
): Promise<Turn | undefined> {
  if (!isExpansionRequest(message, prior)) return
  const text = normalize(message)
  if (cancel.test(text))
    return {
      state: { ...createInitialCoachState(), profile: prior.profile },
      response: {
        version: 1,
        kind: 'answer',
        blocks: [
          {
            kind: 'text',
            text: 'I stopped the edit. Your saved routine is unchanged.',
            evidence: [],
          },
        ],
        limitations: [],
      },
    }
  const plan = { ...prior.expansion }
  const state: CoachState = {
    ...createInitialCoachState(),
    profile: { ...prior.profile },
    expansion: plan,
  }
  state.brief.constraints = prior.brief.constraints.filter((c) => c.kind === 'exclude')
  const ask = (question: string): Turn => ({
    state,
    response: { version: 1, kind: 'clarification', question },
  })
  if (/\bfull gym\b/.test(text)) state.profile.equipment = 'full_gym'
  if (/\b(?:bodyweight|no equipment)\b/.test(text)) state.profile.equipment = 'bodyweight'
  if (/\b(?:only dumbbells?|dumbbells? only)\b|^dumbbells?$/.test(text))
    state.profile.equipment = ['DUMBBELL']

  const total =
    /\b(?:to |to a |make it |keep it )(\d+)[ -]days?\b|^(\d+)(?: days?)?(?: total)?$/.exec(text)
  if (total) plan.total = Number(total[1] ?? total[2])
  const added =
    /\b(?:add(?:ing)?|append(?:ing)?) (?:just )?(\d+) (?:more |mors |extra |additional )?days?\b/.exec(
      text
    )
  if (added) {
    plan.additions = Number(added[1])
    if (prior.expansion && !total) delete plan.total
  }
  const requested = requestedDays(text)
  const repeated = /\b2 (?:more |extra |additional )?(?:push|pull|legs?|upper|lower|full[ -]body) (?:days|workouts)\b/.test(text)
  if (repeated && requested.length === 1) requested.push(requested[0])
  const both = /^(?:add )?both(?: extra days| days)?(?: please)?$/.test(text)
  if (
    prior.expansion?.targetId &&
    (both || (!plan.focuses?.length && plan.additions === 2 && /^yes(?: please)?$/.test(text)))
  ) {
    if (both) delete plan.total
    plan.additions = 2
    if (plan.focuses?.length !== 2) plan.focuses = ['push', 'pull']
  } else if (requested.length) {
    plan.focuses = requested
    if (!added) plan.additions = requested.length
    if (prior.expansion && !total && requested.length === 1) delete plan.total
  }
  if (/\bmilitary press\b/.test(text)) plan.military = true
  if (/\bbench press\b/.test(text)) plan.bench = true
  if (current.test(text)) plan.active = true
  const name = /\b(?:my |the )(?:saved )?([^,.!?]+?) routine\b/.exec(text)?.[1]
  if (name && !current.test(text) && name !== 'saved') {
    if (name !== plan.name || plan.active) delete plan.targetId
    plan.active = false
    plan.name = name
  } else if (/\bppl\b/.test(text) && !plan.active) plan.name = 'ppl'

  if (!readLibrary)
    return ask(
      'I need access to your saved routines to append days. Which saved routine should I use?'
    )
  const library = await readLibrary().catch(() => undefined)
  if (!library) return ask('I could not read your saved routines. Please try again.')
  const { routines, workouts, activeRoutineId } = library
  if (plan.targetId && plan.active && plan.targetId !== activeRoutineId) {
    delete plan.targetId
    delete plan.active
    delete plan.name
    return ask(
      'The current routine differs from the selected routine. Which saved routine should I use? Give its name or say “current routine”.'
    )
  }
  const named = current.test(text) ? [] : routines.filter((r) => normalize(r.name) === text)
  if (!plan.targetId && named.length === 1 && !current.test(text)) plan.active = false
  const matches = plan.targetId
    ? routines.filter((r) => r.id === plan.targetId)
    : named.length
      ? named
      : plan.active
        ? routines.filter((r) => r.id === activeRoutineId)
        : routines.filter((r) => normalize(r.name) === plan.name)
  const [target] = matches
  if (!target || matches.length !== 1) {
    delete plan.targetId
    const options = routines.map((r) => '“' + r.name + '”').join(', ')
    return ask(
      options
        ? 'Which saved routine should I extend? Give a unique name or say “current routine”. Saved routines include ' +
            options +
            '.'
        : 'I found no saved routines. Save a routine first so I can append days to it.'
    )
  }
  plan.targetId = target.id
  plan.name = normalize(target.name)
  const training = target.pattern.filter((day) => day.dayType === 'WORKOUT')
  if (!training.length || training.some((day) => !workouts.some((w) => w.id === day.workoutId)))
    return ask(
      'Please repair the missing workout references in “' + target.name + '” before adding days.'
    )
  const count = training.length
  if (
    prior.expansion?.targetId &&
    total &&
    !added &&
    !requested.length &&
    plan.total === count + 1 &&
    plan.focuses?.length === 2
  ) {
    plan.additions = 1
    delete plan.focuses
  }
  if (prior.expansion && total && !added && !requested.length && plan.total === count + 2 && plan.additions === 1) {
    plan.additions = 2
    delete plan.focuses
  }
  if (plan.total !== undefined && plan.additions && plan.total !== count + plan.additions) {
    return ask(
      `“${target.name}” has ${count} training days. Adding ${plan.additions} makes ${count + plan.additions} total. Did you want ${plan.total} total or ${plan.additions === 2 ? 'both extra days' : 'the requested addition'}?`
    )
  }
  const additions = plan.additions ?? (plan.total === undefined ? undefined : plan.total - count)
  if (additions !== undefined && (additions < 1 || additions > 2))
    return ask('I can append one or two workouts at a time. Which days should I add?')
  const focuses = plan.focuses
  if (!focuses?.length || focuses.length !== additions) {
    plan.additions = additions
    if (additions === 1)
      return ask(
        `Which workout should I add to “${target.name}” for ${count + 1} days total? Choose Push, Pull, Legs, Upper, Lower or Full Body.`
      )
    if (additions === 2)
      return ask(`Which two days should I add to “${target.name}”? Would you like Push and Pull?`)
    return ask(
      `Which one or two days should I add to “${target.name}”? For example, Push or Upper and Lower.`
    )
  }
  state.brief.split = 'custom'
  state.brief.weekdays = focuses.map((focus, day) => ({ day, focus }))
  const pushIndex = focuses.indexOf('push')
  if (plan.military && pushIndex >= 0)
    state.brief.constraints.push(
      {
        kind: 'include',
        scope: pushIndex,
        query: 'Standing Military Press',
        catalogId: military,
        position: 'first',
      },
      {
        kind: 'slot_role',
        scope: pushIndex,
        position: 'first',
        role: 'main_compound',
        target: 'shoulders',
      }
    )
  if (plan.bench && pushIndex >= 0)
    state.brief.constraints.push(
      {
        kind: 'include',
        scope: pushIndex,
        query: 'Barbell Bench Press',
        catalogId: bench,
        position: 'middle',
      },
      {
        kind: 'slot_role',
        scope: pushIndex,
        position: 'middle',
        role: 'secondary_compound',
        target: 'chest',
      }
    )
  const effective = withCoachMemory(state, memory)
  if (effective.profile.equipment === 'unknown')
    return ask('What equipment is available for the new workouts?')
  const pool = typeof source === 'function' ? source(effective.profile.equipment) : source
  const { draft } = solveWorkoutBrief(effective, pool)
  if (draft?.kind !== 'routine_draft' || validateDraftAgainstState(effective, draft, pool).length)
    return ask(
      'I cannot place the requested exercises with those constraints and equipment. What would you like to change?'
    )
  draft.appendTo = {
    id: target.id,
    title: target.name,
    updatedAt: target.updatedAt,
    pattern: JSON.stringify(target.pattern),
  }
  draft.routine =
    target.routineType === 'WEEKLY_COMPLETION'
      ? {
          type: 'WEEKLY_COMPLETION',
          title: target.name,
          workoutRefs: draft.workouts.map((w) => w.ref),
        }
      : {
          type: 'SEQUENTIAL',
          title: target.name,
          days: draft.workouts.map((w) => ({ kind: 'workout', workoutRef: w.ref })),
        }
  const titles = draft.workouts.map((w) => w.title).join(' and ')
  draft.coachMessage = `Review ${titles} for “${target.name}”. Saving will keep all ${count} training days and any rest days, then append ${titles} for ${count + focuses.length} training days total.`
  if (plan.military && pushIndex >= 0)
    draft.coachMessage += ' Standing Military Press comes first on Push.'
  if (plan.bench && pushIndex >= 0)
    draft.coachMessage += ' Barbell Bench Press is the secondary compound in the middle.'
  state.draft = draft
  return { state, response: draft }
}
