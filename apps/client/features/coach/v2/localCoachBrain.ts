import { z } from 'zod'
import { exerciseCatalog } from '../../../lib/exercises/catalog'
import { coachInstructions } from '../prompts'
import type { CoachRuntimeSession } from '../runtime/types'
import {
  coachActionSchema,
  type CoachAction,
  type CoachBrain,
  type CoachBrainContext,
  type CoachState,
  type Draft,
} from './types'

const narrateSchema = z.strictObject({ text: z.string().trim().min(1) })
const exerciseNameById = new Map(exerciseCatalog.map((exercise) => [exercise.id, exercise.name]))

/**
 * Single flat JSON object schema for llama.rn GBNF grammar generation.
 * Avoids multi-branch `anyOf` grammars that slow down 2B inference and bias the model toward `reply`.
 */
const flatActionWireSchema = z.object({
  action: z.enum(['update_brief', 'edit_draft', 'lookup', 'ask', 'reply']),
  text: z.string().optional(),
  field: z.string().optional(),
  split: z.enum(['single', 'ppl', 'upper_lower', 'full_body', 'custom']).optional(),
  focus: z.enum(['push', 'pull', 'legs', 'upper', 'lower', 'full_body']).optional(),
  daysPerWeek: z.number().int().min(1).max(7).optional(),
  equipment: z.enum(['full_gym', 'bodyweight', 'dumbbells', 'barbell', 'kettlebells', 'bands']).optional(),
  limitations: z.string().optional(),
  exerciseCountMin: z.number().int().min(1).max(12).optional(),
  exerciseCountMax: z.number().int().min(1).max(12).optional(),
  primaryMuscleMin: z.number().int().min(1).max(8).optional(),
  primaryMuscleMax: z.number().int().min(1).max(8).optional(),
  secondaryMuscleMin: z.number().int().min(0).max(6).optional(),
  secondaryMuscleMax: z.number().int().min(0).max(6).optional(),
  mainCompoundPosition: z.enum(['first', 'middle', 'last']).optional(),
  secondaryCompoundPosition: z.enum(['first', 'middle', 'last']).optional(),
  sets: z.number().int().min(1).max(10).optional(),
  repsMin: z.number().int().min(1).max(50).optional(),
  repsMax: z.number().int().min(1).max(50).optional(),
  restSeconds: z.number().int().min(0).max(600).optional(),
  maxMinutes: z.number().int().min(5).max(240).optional(),
  includeExercise: z.string().optional(),
  excludeTag: z.string().optional(),
  repeatAcrossDays: z.boolean().optional(),
  op: z.enum(['swap', 'add', 'remove', 'move', 'set_scheme']).optional(),
  day: z.number().int().min(1).max(7).optional(),
  slot: z.number().int().min(1).max(20).optional(),
  targetSlot: z.number().int().min(1).max(20).optional(),
  exerciseQuery: z.string().optional(),
  reps: z.number().int().min(1).max(50).optional(),
  tool: z.enum(['history', 'catalog', 'knowledge']).optional(),
  query: z.string().optional(),
})

function stripEmptyValues(raw: unknown): unknown {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return raw
  const cleaned: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (value === null || value === undefined || value === '') continue
    cleaned[key] = value
  }
  return cleaned
}

function coerceWireToCoachAction(raw: unknown, userMessage: string): CoachAction | null {
  const cleaned = stripEmptyValues(raw)
  const direct = coachActionSchema.safeParse(cleaned)
  const flat = flatActionWireSchema.safeParse(cleaned)

  let action: CoachAction | null = direct.success ? direct.data : null
  if (!action && flat.success) {
    const d = flat.data
    if (d.action === 'reply' && d.text?.trim()) {
      action = { action: 'reply', text: d.text.trim() }
    } else if (d.action === 'ask' && d.field?.trim() && d.text?.trim()) {
      action = { action: 'ask', field: d.field.trim(), text: d.text.trim() }
    } else if (d.action === 'lookup' && d.tool && d.query?.trim()) {
      action = { action: 'lookup', tool: d.tool, query: d.query.trim() }
    } else if (d.action === 'edit_draft') {
      const inferredOp =
        d.op ??
        (d.targetSlot !== undefined
          ? 'move'
          : d.slot !== undefined && d.exerciseQuery?.trim()
            ? 'swap'
            : d.exerciseQuery?.trim()
              ? 'add'
              : d.sets !== undefined || d.reps !== undefined || d.restSeconds !== undefined
                ? 'set_scheme'
                : d.slot !== undefined && /\b(?:remove|delete|drop)\b/i.test(userMessage)
                  ? 'remove'
                  : undefined)
      if (inferredOp) {
        const parsed = coachActionSchema.safeParse({
          action: 'edit_draft',
          op: inferredOp,
          ...(d.day !== undefined ? { day: d.day } : {}),
          ...(d.slot !== undefined ? { slot: d.slot } : {}),
          ...(d.targetSlot !== undefined ? { targetSlot: d.targetSlot } : {}),
          ...(d.exerciseQuery?.trim() ? { exerciseQuery: d.exerciseQuery.trim() } : {}),
          ...(d.sets !== undefined ? { sets: d.sets } : {}),
          ...(d.reps !== undefined ? { reps: d.reps } : {}),
          ...(d.restSeconds !== undefined ? { restSeconds: d.restSeconds } : {}),
        })
        action = parsed.success ? parsed.data : null
      }
    } else if (d.action === 'update_brief') {
      const equipment =
        d.equipment === 'full_gym' || d.equipment === 'bodyweight'
          ? d.equipment
          : d.equipment
            ? [d.equipment]
            : undefined
      const limitations = d.limitations?.trim()
        ? d.limitations
            .split(/[,;]/)
            .map((s) => s.trim())
            .filter(Boolean)
        : undefined
      const parsed = coachActionSchema.safeParse({
        action: 'update_brief',
        ...(d.split ? { split: d.split } : {}),
        ...(d.focus ? { focus: d.focus } : {}),
        ...(d.day !== undefined ? { day: d.day } : {}),
        ...(d.daysPerWeek !== undefined ? { daysPerWeek: d.daysPerWeek } : {}),
        ...(equipment !== undefined ? { equipment } : {}),
        ...(limitations?.length ? { limitations } : {}),
        ...(d.repeatAcrossDays !== undefined ? { repeatAcrossDays: d.repeatAcrossDays } : {}),
        ...(d.exerciseCountMin !== undefined ? { exerciseCountMin: d.exerciseCountMin } : {}),
        ...(d.exerciseCountMax !== undefined ? { exerciseCountMax: d.exerciseCountMax } : {}),
        ...(d.primaryMuscleMin !== undefined ? { primaryMuscleMin: d.primaryMuscleMin } : {}),
        ...(d.primaryMuscleMax !== undefined ? { primaryMuscleMax: d.primaryMuscleMax } : {}),
        ...(d.secondaryMuscleMin !== undefined ? { secondaryMuscleMin: d.secondaryMuscleMin } : {}),
        ...(d.secondaryMuscleMax !== undefined ? { secondaryMuscleMax: d.secondaryMuscleMax } : {}),
        ...(d.mainCompoundPosition ? { mainCompoundPosition: d.mainCompoundPosition } : {}),
        ...(d.secondaryCompoundPosition ? { secondaryCompoundPosition: d.secondaryCompoundPosition } : {}),
        ...(d.sets !== undefined ? { sets: d.sets } : {}),
        ...(d.repsMin !== undefined ? { repsMin: d.repsMin } : {}),
        ...(d.repsMax !== undefined ? { repsMax: d.repsMax } : {}),
        ...(d.restSeconds !== undefined ? { restSeconds: d.restSeconds } : {}),
        ...(d.maxMinutes !== undefined ? { maxMinutes: d.maxMinutes } : {}),
        ...(d.includeExercise?.trim() ? { includeExercise: d.includeExercise.trim() } : {}),
        ...(d.excludeTag?.trim() ? { excludeTag: d.excludeTag.trim() } : {}),
      })
      action = parsed.success ? parsed.data : null
    }
  }

  return guardExplicitConstraints(action, userMessage)
}

/**
 * Lightweight safety net for known 2B Q4 field drops / edit misroutes:
 * ensures explicit numeric/equipment/limitation facts in the user's message aren't lost.
 */
function guardExplicitConstraints(action: CoachAction | null, message: string): CoachAction | null {
  if (!action) return null
  const text = message.trim()

  // Fix Q4 misrouting "Make it 4 sets of 8-10 reps" or "Keep it under 25 minutes" into edit_draft swap/add
  if (action.action === 'edit_draft' && (action.op === 'swap' || action.op === 'add')) {
    const schemeMatch = /\b(\d+)\s*sets?\s*(?:of\s*)?(\d+)(?:\s*[-–to]+\s*(\d+))?\s*reps?\b/i.exec(text)
    if (schemeMatch && !/\b(?:swap|replace|substitute)\b/i.test(text)) {
      const sets = Number(schemeMatch[1])
      const repsMin = Number(schemeMatch[2])
      const repsMax = Number(schemeMatch[3] ?? schemeMatch[2])
      return { action: 'update_brief', sets, repsMin, repsMax }
    }
    const minMatch = /\b(?:under|max(?:imum)?|within|keep it to|at most)\s*(\d+)\s*(?:minutes?|mins?)\b/i.exec(text)
    if (minMatch && !/\b(?:add|swap|replace)\b/i.test(text)) {
      return { action: 'update_brief', maxMinutes: Number(minMatch[1]) }
    }
  }

  // Fix Q4 copying an unrelated lookup/knowledge example on conversational/vague/planning prompts
  if (action.action === 'lookup' && action.tool === 'knowledge') {
    if (/^(?:what do you mean|why|huh|explain)\b/i.test(text)) {
      return {
        action: 'reply',
        text: 'I need to know what equipment you have available (such as a full gym, dumbbells, or bodyweight only) so I can pick exercises you can perform.',
      }
    }
    if (/\bhelp me get stronger\b/i.test(text)) {
      return {
        action: 'ask',
        field: 'split',
        text: 'How many days per week would you like to train, and what equipment do you have available?',
      }
    }
    if (/\b(?:ppl|push[\s/-]+pull[\s/-]+legs?|upper\s*\/\s*lower|upper[- ]lower|full[- ]gym|dumbbells?|body ?weight|\d+\s*-?\s*days?\s*(?:a|per)\s*week|build me a plan)\b/i.test(text)) {
      action = { action: 'update_brief' }
    }
  }

  // Fix Q4 bypassing catalog lookup on "What exercises target <muscle>?"
  if (action.action === 'reply') {
    const catMatch = /\bwhat\s+(?:exercises?|movements?)\s+(?:target|work|train|hit)\s+([a-z\s-]+?)[?!.]*$/i.exec(text)
    if (catMatch) {
      return { action: 'lookup', tool: 'catalog', query: catMatch[1].trim() }
    }
  }

  if (action.action !== 'update_brief') return action

  const patched = { ...action }
  // Fix Q4 confusing a single workout ("an upper body workout", "a single full-body workout", "a pull workout") with a multi-day split
  const asksMultiDay = /\b(?:ppl|push[\s/-]+pull[\s/-]+legs?|upper\s*\/\s*lower|upper[- ]lower|routine|split|\d+\s*-?\s*days?)\b/i.test(text)
  if (!asksMultiDay && /\b(?:single|a|an)\s+(?:[a-z-]+\s+){0,3}workout\b/i.test(text)) {
    patched.split = 'single'
    if (/\bupper(?:[- ]body)?\b/i.test(text)) patched.focus = 'upper'
    else if (/\blower(?:[- ]body)?\b/i.test(text)) patched.focus = 'lower'
    else if (/\bpush\b/i.test(text)) patched.focus = 'push'
    else if (/\bpull\b/i.test(text)) patched.focus = 'pull'
    else if (/\blegs?\b/i.test(text)) patched.focus = 'legs'
    else if (/\bfull[- ]body\b/i.test(text)) patched.focus = 'full_body'
  }
  // Preserve explicit maxMinutes accurately (prevents 2B hallucinating 20 when user wrote 25)
  const explicitMin = /\b(?:under|max(?:imum)?|within|in|keep it to|at most)\s*(\d+)\s*(?:minutes?|mins?)\b/i.exec(text)
  if (explicitMin) {
    const mins = Number(explicitMin[1])
    if (mins >= 5 && mins <= 240) patched.maxMinutes = mins
  }
  // Preserve explicit "include <exercise>"
  if (!patched.includeExercise) {
    const inc = /\binclude\s+([a-z0-9][a-z0-9\s-]{2,45}?)(?=\s+(?:in|on|for)\s+(?:a|an|the|my|day)\b|[.,;!?]|$)/i.exec(text)
    if (inc && !/\b(?:compound|isolation|accessory|exercises?|movements?)\b/i.test(inc[1])) {
      patched.includeExercise = inc[1].trim()
    }
  }
  // Preserve explicit equipment if 2B dropped it
  if (patched.equipment === undefined) {
    if (/\b(?:body ?weight(?:[- ]only)?|no equipment)\b/i.test(text)) {
      patched.equipment = 'bodyweight'
    } else if (/\bfull[- ]gym\b/i.test(text)) {
      patched.equipment = 'full_gym'
    } else if (/\bdumbbells?\s+only\b|\bonly\s+dumbbells?\b/i.test(text)) {
      patched.equipment = ['dumbbells']
    }
  }
  // Preserve explicit split & compound position cues if 2B dropped them
  if (!patched.split) {
    if (/\bppl\b|\bpush[\s/-]+pull[\s/-]+legs?\b/i.test(text)) patched.split = 'ppl'
    else if (/\bupper\s*\/\s*lower\b|\bupper[- ]lower\b/i.test(text)) patched.split = 'upper_lower'
  }
  if (!patched.mainCompoundPosition && /\b(?:one|1|a)\s+main\s+compound\b/i.test(text)) {
    patched.mainCompoundPosition = 'first'
  }
  if (!patched.secondaryCompoundPosition && /\bsecondary\s+compound\b[^.!?\n]{0,30}\bmiddle\b/i.test(text)) {
    patched.secondaryCompoundPosition = 'middle'
  }
  // Preserve exact exercise count ("with 8 exercises") when 2B widens max to 10
  const exactExCount = /\b(?:with|exactly)\s+(\d+)\s+exercises?\b/i.exec(text)
  if (exactExCount && !/\b(?:at least|min|or more|\+)\b/i.test(text)) {
    const n = Number(exactExCount[1])
    if (n >= 1 && n <= 12) {
      patched.exerciseCountMin = n
      patched.exerciseCountMax = n
    }
  }
  // Preserve explicit "avoid jumping" / "no jumping"
  if (!patched.excludeTag && /\b(?:avoid|no|without)\s+jumping\b/i.test(text)) {
    patched.excludeTag = 'jump'
  }
  // Preserve explicit knee/shoulder/back pain limitation (ignoring "no pain no gain")
  if (
    !patched.limitations?.length &&
    !/\bno pain no gain\b/i.test(text) &&
    /\b(knee|shoulder|lower back|back|wrist)\s+(?:pain|injury|discomfort|issues?)\b/i.test(text)
  ) {
    const m = /\b(knee|shoulder|lower back|back|wrist)\s+(?:pain|injury|discomfort|issues?)\b/i.exec(text)
    if (m) patched.limitations = [`${m[1].toLowerCase()} pain`]
  }
  // Preserve explicit "N days a week"
  if (patched.daysPerWeek === undefined) {
    const daysMatch = /\b([1-7])\s*(?:-|\s)?days?(?:\s+a\s+week|\s+per\s+week|\/week)?\b/i.exec(text)
    if (daysMatch && !/\bday\s+[1-7]\b/i.test(text)) {
      patched.daysPerWeek = Number(daysMatch[1])
    }
  }
  // Preserve explicit "Make day N have M exercises"
  const dayCountMatch = /\bday\s+([1-7])\b[^.!?\n]{0,25}\b(\d+)\s+exercises?\b/i.exec(text)
  if (dayCountMatch) {
    patched.day = Number(dayCountMatch[1])
    const n = Number(dayCountMatch[2])
    if (n >= 1 && n <= 12) {
      patched.exerciseCountMin = n
      patched.exerciseCountMax = n
    }
  }
  return patched
}

function summarizeDraft(draft: Draft): string {
  const workouts = draft.kind === 'workout_draft' ? [draft.workout] : draft.workouts
  return workouts
    .map((workout, dayIdx) => {
      const items = workout.exercises
        .map((ex, slotIdx) => {
          const name = exerciseNameById.get(ex.catalogId) ?? ex.catalogId
          const firstSet = ex.sets[0]
          const work =
            firstSet?.kind === 'timed'
              ? `${ex.sets.length}x${firstSet.durationSeconds}s`
              : `${ex.sets.length}x${firstSet?.repetitions ?? 10}`
          return `${slotIdx + 1}. ${name} (${work})`
        })
        .join(', ')
      return `Day ${dayIdx + 1} (${workout.title}): ${items}`
    })
    .join('\n')
}

export function formatCoachStateSummary(state: CoachState): string {
  const lines: string[] = []
  const eq = Array.isArray(state.profile.equipment)
    ? state.profile.equipment.join(', ')
    : state.profile.equipment
  lines.push(`Equipment: ${eq}`)
  if (state.profile.limitations.length) {
    lines.push(`Limitations: ${state.profile.limitations.join(', ')}`)
  }
  if (state.brief.split || state.brief.focus) {
    lines.push(
      `Split: ${state.brief.split ?? 'single'}${state.brief.focus ? ` (${state.brief.focus})` : ''}${state.brief.daysPerWeek ? ` ${state.brief.daysPerWeek}d` : ''}`
    )
  }
  if (state.brief.constraints.length) {
    lines.push(`Constraints: ${JSON.stringify(state.brief.constraints)}`)
  }
  if (state.pending) {
    lines.push(`Pending (${state.pending.field}): ${state.pending.question}`)
  }
  if (state.draft) {
    lines.push(`Active draft:\n${summarizeDraft(state.draft)}`)
  }
  return lines.join('\n')
}

export function buildActPrompt(context: CoachBrainContext): string {
  const historyLines = (context.history ?? [])
    .slice(-4)
    .map((turn) => `${turn.role === 'user' ? 'User' : 'Coach'}: ${turn.text}`)
    .join('\n')

  return [
    'Return one JSON action for the user message. Omit unstated fields.',
    'RULES:',
    '- NEVER use "reply" to create or promise a workout/routine; ALWAYS use "update_brief".',
    '- Use "update_brief" for split, focus (push/pull/legs/upper/lower/full_body), equipment, limitations, sets/reps, maxMinutes, excludeTag, day-scoped counts, or muscle quotas.',
    '- Use "edit_draft" ONLY to swap/add/remove/move a specific exercise slot.',
    '- Use "lookup" with tool "catalog" when asked what exercises target a muscle, or tool "knowledge" for training terms like RPE.',
    'Examples:',
    '"Build a PPL plan with a main compound first and secondary compound in the middle" -> {"action":"update_brief","split":"ppl","mainCompoundPosition":"first","secondaryCompoundPosition":"middle"}',
    '"I have access to a full gym" -> {"action":"update_brief","equipment":"full_gym"}',
    '"At least 3 exercises for main muscle and 1-2 for each secondary" -> {"action":"update_brief","primaryMuscleMin":3,"secondaryMuscleMin":1,"secondaryMuscleMax":2}',
    '"Make it 4 sets of 8-10 reps" -> {"action":"update_brief","sets":4,"repsMin":8,"repsMax":10}',
    '"Keep it under 25 minutes" -> {"action":"update_brief","maxMinutes":25}',
    '"Make day 2 have 6 exercises" -> {"action":"update_brief","day":2,"exerciseCountMin":6,"exerciseCountMax":6}',
    '"Build a full gym push workout" -> {"action":"update_brief","split":"single","focus":"push","equipment":"full_gym"}',
    '"Swap slot 2 on day 1 for dumbbell flyes" -> {"action":"edit_draft","op":"swap","day":1,"slot":2,"exerciseQuery":"dumbbell flyes"}',
    '"What exercises target lats?" -> {"action":"lookup","tool":"catalog","query":"lats"}',
    '"What do you mean?" -> {"action":"reply","text":"I need to know your available equipment so I pick exercises you can do."}',
    '',
    'State:',
    formatCoachStateSummary(context.state),
    ...(historyLines ? ['', 'Recent chat:', historyLines] : []),
    '',
    `Latest user message: ${JSON.stringify(context.message)}`,
  ].join('\n')
}

export function buildNarratePrompt(context: CoachBrainContext): string {
  const obs = (context.observations ?? []).join('\n')
  return [
    'Write a concise, accurate 1-2 sentence coaching reply in JSON {"text": "..."}.',
    'Use only facts from the observations below. For RPE, define it as Rating of Perceived Exertion (1-10 scale).',
    '',
    ...(obs ? ['Observations:', obs] : []),
    '',
    `User message: ${JSON.stringify(context.message)}`,
  ].join('\n')
}

async function runStateless(
  getSession: () => Promise<CoachRuntimeSession>,
  prompt: string,
  finalResponseSchema: object,
  maxOutputTokens: number,
  signal: AbortSignal
) {
  const session = await getSession()
  if (session.reset) {
    await session.reset()
    await session.appendSystemMessage(coachInstructions)
  }
  await session.appendUserMessage(prompt)
  return session.generate({ finalResponseSchema, maxOutputTokens, signal })
}

export function createLocalCoachBrain(input: {
  getSession: () => Promise<CoachRuntimeSession>
  signal: AbortSignal
  maxOutputTokens?: number
}): CoachBrain {
  const actTokens = Math.min(input.maxOutputTokens ?? 160, 160)
  const narrateTokens = Math.min(input.maxOutputTokens ?? 120, 120)
  const actionSchema = z.toJSONSchema(flatActionWireSchema)
  const textSchema = z.toJSONSchema(narrateSchema)

  return {
    async act(context) {
      try {
        const result = await runStateless(
          input.getSession,
          buildActPrompt(context),
          actionSchema,
          actTokens,
          input.signal
        )
        if (result.kind !== 'final') return null
        return coerceWireToCoachAction(result.content, context.message)
      } catch {
        return null
      }
    },

    async narrate(context) {
      try {
        const result = await runStateless(
          input.getSession,
          buildNarratePrompt(context),
          textSchema,
          narrateTokens,
          input.signal
        )
        if (result.kind !== 'final') return null
        const parsed = narrateSchema.safeParse(result.content)
        return parsed.success ? parsed.data.text : null
      } catch {
        return null
      }
    },
  }
}
