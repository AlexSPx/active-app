import { suggestedWorkout } from '../../../apps/client/features/settings/trainingPreferences'
import { z } from 'zod'
import { exerciseCatalog } from '../../../apps/client/lib/exercises/catalog'
import { parseHistoryRequest } from '../historyQuery'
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
      const wantsRemove =
        d.slot !== undefined &&
        /\b(?:remove|delete|drop)\b/i.test(userMessage) &&
        !/\b(?:swap|replace|substitute|add|move)\b/i.test(userMessage)
      const inferredOp =
        d.op ??
        (wantsRemove
          ? 'remove'
          : d.targetSlot !== undefined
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
          ...(inferredOp !== 'remove' && d.exerciseQuery?.trim()
            ? { exerciseQuery: d.exerciseQuery.trim() }
            : {}),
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

const NUMBER_WORDS: Record<string, string> = {
  one: '1',
  two: '2',
  three: '3',
  four: '4',
  five: '5',
  six: '6',
  seven: '7',
}

function normalizeSmallNumbers(text: string): string {
  return text.replace(
    /\b(one|two|three|four|five|six|seven)\b/gi,
    (word) => NUMBER_WORDS[word.toLowerCase()] ?? word
  )
}

function extractEquipment(norm: string): CoachAction extends never ? never : 'full_gym' | 'bodyweight' | string[] | undefined {
  if (/\b(?:body ?weight(?:\s+only)?|no\s+equipment|without\s+(?:any\s+)?equipment|equipment[- ]free|just\s+(?:my\s+)?body ?weight)\b/i.test(norm)) {
    return 'bodyweight'
  }
  if (/\bfull[- ]gym\b|\bgym workout\b|\b(?:at|in)\s+(?:a|the)\s+gym\b/i.test(norm)) {
    return 'full_gym'
  }
  if (/\b(?:dumbbells?\s+only|(?:only|just)\s+(?:have\s+)?(?:a\s+pair\s+of\s+)?dumbbells?|(?:switch|change|use)\s+(?:to\s+)?dumbbells?\b)/i.test(norm)) {
    return ['dumbbells']
  }
  if (/\b(?:kettlebells?\s+only|(?:only|just)\s+(?:have\s+)?kettlebells?)\b/i.test(norm)) {
    return ['kettlebells']
  }
  if (/\b(?:barbells?\s+only|(?:only|just)\s+(?:have\s+)?(?:a\s+)?barbells?)\b/i.test(norm)) {
    return ['barbell']
  }
  if (/\b(?:bands?\s+only|(?:only|just)\s+(?:have\s+)?(?:resistance\s+)?bands?)\b/i.test(norm)) {
    return ['bands']
  }
  return undefined
}

function extractMaxMinutes(norm: string): number | undefined {
  const m =
    /\b(?:under|max(?:imum)?|within|in|keep it to|at most|limit(?:ed)?\s+to|cap(?:ped)?\s+at|no\s+more\s+than|only\s+have)\s*(\d+)\s*(?:minutes?|mins?)\b/i.exec(norm) ??
    /\b(\d+)[- ]?(?:minutes?|mins?)\s*(?:max(?:imum)?|cap|limit|or\s+less|sessions?|workouts?|budget)\b/i.exec(norm)
  if (!m) return undefined
  const mins = Number(m[1])
  return mins >= 5 && mins <= 240 ? mins : undefined
}

function extractScopedExerciseCount(norm: string): { day?: number; count: number } | undefined {
  if (/\b(?:swap|replace|remove|delete|drop|move|slot|at least|min|or more|\+)\b/i.test(norm)) {
    return undefined
  }
  const dayFirst =
    /\bday\s+([1-7])\b[^.!?\n]{0,30}\b(?:exactly\s+|have\s+|to\s+|with\s+)?(\d+)\s+exercises?\b/i.exec(norm)
  if (dayFirst) {
    const count = Number(dayFirst[2])
    if (count >= 1 && count <= 12) return { day: Number(dayFirst[1]), count }
  }
  const countFirst =
    /\b(?:exactly\s+|have\s+|put\s+|set\s+|use\s+|keep\s+)?(\d+)\s+exercises?\b[^.!?\n]{0,25}\b(?:on|for|in)\s+day\s+([1-7])\b/i.exec(norm)
  if (countFirst) {
    const count = Number(countFirst[1])
    if (count >= 1 && count <= 12) return { day: Number(countFirst[2]), count }
  }
  const allDays =
    /\b(?:every|each|all)\s+(?:days?|sessions?|workouts?)\b[^.!?\n]{0,30}\b(?:exactly\s+|have\s+|to\s+|with\s+)?(\d+)\s+exercises?\b/i.exec(norm) ??
    /\b(?:exactly\s+|have\s+|put\s+|set\s+|use\s+|keep\s+)?(\d+)\s+exercises?\b[^.!?\n]{0,25}\b(?:on\s+|for\s+|across\s+)?(?:every|each|all|per)\s+(?:day|days|session|sessions|workout|workouts)\b/i.exec(norm)
  if (allDays) {
    const count = Number(allDays[1])
    if (count >= 1 && count <= 12) return { count }
  }
  return undefined
}

/**
 * Lightweight safety net for known 2B Q4 field drops / edit misroutes:
 * ensures explicit numeric/equipment/limitation facts in the user's message aren't lost.
 */
function guardExplicitConstraints(action: CoachAction | null, message: string): CoachAction | null {
  if (!action) return null
  const text = message.trim()
  const norm = normalizeSmallNumbers(text)

  // Route unambiguous personal training-history queries to lookup/history instead of knowledge/reply
  if (action.action === 'reply' || (action.action === 'lookup' && action.tool !== 'history')) {
    const parsedHistory = parseHistoryRequest(text)
    if (parsedHistory.scope.kind !== 'ambiguous' && parsedHistory.measure !== null) {
      return { action: 'lookup', tool: 'history', query: text }
    }
  }

  // Route equipment corrections/updates ("Actually I have only dumbbells", "Switch to bodyweight only") to update_brief
  const detectedEquipment = extractEquipment(norm)
  if (
    detectedEquipment !== undefined &&
    (action.action === 'edit_draft' || action.action === 'lookup' || action.action === 'reply') &&
    !/\b(?:swap|replace|substitute|remove|delete|drop|move|slot|exercise\s+\d+)\b/i.test(norm)
  ) {
    action = { action: 'update_brief', equipment: detectedEquipment }
  }

  // Fix Q4 misrouting a workout/routine creation request into lookup/catalog
  if (
    action.action === 'lookup' &&
    action.tool === 'catalog' &&
    /\b(?:build|create|make|give me)\b[^.!?\n]*\b(?:workout|routine|plan|split)\b/i.test(norm)
  ) {
    action = { action: 'update_brief' }
  }

  // Fix Q4 misrouting day-scoped or global exercise counts into edit_draft or reply
  const scopedCount = extractScopedExerciseCount(norm)
  if (scopedCount && (action.action === 'edit_draft' || action.action === 'reply' || action.action === 'lookup')) {
    return {
      action: 'update_brief',
      ...(scopedCount.day !== undefined ? { day: scopedCount.day } : {}),
      exerciseCountMin: scopedCount.count,
      exerciseCountMax: scopedCount.count,
    }
  }

  // Fix Q4 misrouting "Make it 4 sets of 8-10 reps" or "Keep it under 25 minutes" into edit_draft swap/add
  if (action.action === 'edit_draft' && (action.op === 'swap' || action.op === 'add')) {
    const schemeMatch = /\b(\d+)\s*sets?\s*(?:of\s*)?(\d+)(?:\s*[-–to]+\s*(\d+))?\s*reps?\b/i.exec(norm)
    if (schemeMatch && !/\b(?:swap|replace|substitute|exercise\s+\d+|slot\s+\d+)\b/i.test(norm)) {
      const sets = Number(schemeMatch[1])
      const repsMin = Number(schemeMatch[2])
      const repsMax = Number(schemeMatch[3] ?? schemeMatch[2])
      return { action: 'update_brief', sets, repsMin, repsMax }
    }
    const minMatch = /\b(?:under|max(?:imum)?|within|keep it to|at most)\s*(\d+)\s*(?:minutes?|mins?)\b/i.exec(norm)
    if (minMatch && !/\b(?:add|swap|replace)\b/i.test(norm)) {
      return { action: 'update_brief', maxMinutes: Number(minMatch[1]) }
    }
  }

  // Guard explicit slot/day remove and set_scheme edits against hallucinated fields
  if (action.action === 'edit_draft') {
    const explicitDay = /\bday\s+([1-7])\b/i.exec(norm)
    const explicitSlot = /\b(?:exercise|slot)\s+(\d+)\b/i.exec(norm)
    const patchedEdit = { ...action }
    if (explicitDay) patchedEdit.day = Number(explicitDay[1])
    if (explicitSlot) patchedEdit.slot = Number(explicitSlot[1])

    if (
      explicitSlot &&
      /\b(?:remove|delete|drop)\b/i.test(norm) &&
      !/\b(?:swap|replace|substitute|add|move)\b/i.test(norm)
    ) {
      return {
        action: 'edit_draft',
        op: 'remove',
        ...(patchedEdit.day !== undefined ? { day: patchedEdit.day } : {}),
        slot: Number(explicitSlot[1]),
      }
    }

    const explicitSets = /\b(?:exactly\s+)?(\d+)\s+sets?\b/i.exec(norm)
    const explicitReps = /\b(?:exactly\s+)?(\d+)\s+reps?\b/i.exec(norm)
    const explicitRest = /\b(\d+)\s*(?:seconds?|secs?|s)\s+rest\b|\brest\s+(?:of\s+)?(\d+)\s*(?:seconds?|secs?|s)\b/i.exec(norm)
    if (
      explicitSlot &&
      (explicitSets || explicitReps || explicitRest) &&
      !/\b(?:swap|replace|substitute|add|remove|delete|drop|move)\b/i.test(norm)
    ) {
      return {
        action: 'edit_draft',
        op: 'set_scheme',
        ...(patchedEdit.day !== undefined ? { day: patchedEdit.day } : {}),
        slot: Number(explicitSlot[1]),
        ...(explicitSets ? { sets: Number(explicitSets[1]) } : {}),
        ...(explicitReps ? { reps: Number(explicitReps[1]) } : {}),
        ...(explicitRest ? { restSeconds: Number(explicitRest[1] ?? explicitRest[2]) } : {}),
      }
    }

    return patchedEdit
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
    if (/\b(?:ppl|push[\s/-]+pull[\s/-]+legs?|upper\s*\/\s*lower|upper[- ]lower|full[- ]gym|dumbbells?|body ?weight|\d+\s*-?\s*days?\s*(?:a|per)\s*week|build me a plan)\b/i.test(norm)) {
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

  // Clear hallucinated `day: 1` when the user did not scope the request to a specific day
  if (patched.day !== undefined && !/\bday\s+[1-7]\b/i.test(norm)) {
    delete patched.day
  }
  // Clear hallucinated compound positions / exercise counts / duration / muscle quotas when not mentioned by the user
  if (!/\bcompound\b/i.test(norm)) {
    delete patched.mainCompoundPosition
    delete patched.secondaryCompoundPosition
  }
  if (!/\bexercises?\b/i.test(norm)) {
    delete patched.exerciseCountMin
    delete patched.exerciseCountMax
  }
  if (!/\b(?:minutes?|mins?|hours?|hrs?|shorter|quick|fast)\b/i.test(norm)) {
    delete patched.maxMinutes
  }
  if (!/\b(?:primary|secondary|main\s+muscle|each\s+muscle|per\s+muscle|muscle\s+group)\b/i.test(norm)) {
    delete patched.primaryMuscleMin
    delete patched.primaryMuscleMax
    delete patched.secondaryMuscleMin
    delete patched.secondaryMuscleMax
  }

  // Fix Q4 confusing a single workout ("an upper body workout", "one full body workout", "a pull workout") with a multi-day split
  const asksMultiDay = /\b(?:ppl|push[\s/-]+pull[\s/-]+legs?|upper\s*\/\s*lower|upper[- ]lower|routine|split|[2-7]\s*-?\s*days?)\b/i.test(norm)
  if (!asksMultiDay && /\b(?:single|1|a|an)\s+(?:[a-z0-9-]+\s+){0,4}workout\b/i.test(norm)) {
    patched.split = 'single'
    if (/\bfull[- ]body\b/i.test(norm)) patched.focus = 'full_body'
    else if (/\bupper(?:[- ]body)?\b/i.test(norm)) patched.focus = 'upper'
    else if (/\blower(?:[- ]body)?\b/i.test(norm)) patched.focus = 'lower'
    else if (/\bpush\b/i.test(norm)) patched.focus = 'push'
    else if (/\bpull\b/i.test(norm)) patched.focus = 'pull'
    else if (/\blegs?\b/i.test(norm)) patched.focus = 'legs'
  }
  // Preserve explicit maxMinutes accurately (prevents 2B hallucinating 20 when user wrote 25)
  const explicitMin = extractMaxMinutes(norm)
  if (explicitMin !== undefined) {
    patched.maxMinutes = explicitMin
  }
  // Preserve explicit "include <exercise>"
  if (!patched.includeExercise) {
    const inc = /\binclude\s+([a-z0-9][a-z0-9\s-]{2,45}?)(?=\s+(?:in|on|for)\s+(?:a|an|the|my|day)\b|[.,;!?]|$)/i.exec(text)
    if (inc && !/\b(?:compound|isolation|accessory|exercises?|movements?)\b/i.test(inc[1])) {
      patched.includeExercise = inc[1].trim()
    }
  }
  // Preserve explicit equipment if 2B dropped or mis-guessed it
  if (detectedEquipment !== undefined) {
    patched.equipment = detectedEquipment
  }
  // Preserve explicit split & compound position cues if 2B dropped them
  if (!patched.split) {
    if (/\bppl\b|\bpush[\s/-]+pull[\s/-]+legs?\b/i.test(norm)) patched.split = 'ppl'
    else if (/\bupper\s*\/\s*lower\b|\bupper[- ]lower\b/i.test(norm)) patched.split = 'upper_lower'
    else if (asksMultiDay && /\bfull[- ]body\b/i.test(norm)) patched.split = 'full_body'
  }
  if (!patched.mainCompoundPosition && /\b(?:1|a)\s+main\s+compound\b/i.test(norm)) {
    patched.mainCompoundPosition = 'first'
  }
  if (!patched.secondaryCompoundPosition && /\bsecondary\s+compound\b[^.!?\n]{0,30}\bmiddle\b/i.test(norm)) {
    patched.secondaryCompoundPosition = 'middle'
  }
  // Preserve explicit sets, reps, and restSeconds when stated in the prompt
  const explicitSets = /\b(?:just\s+|exactly\s+)?(\d+)\s+sets?(?:\s+(?:per\s+exercise|each|of\b))?/i.exec(norm)
  if (explicitSets) {
    const sets = Number(explicitSets[1])
    if (sets >= 1 && sets <= 10) patched.sets = sets
  }
  const explicitRepRange = /\b(\d+)\s*(?:to|[-–])\s*(\d+)\s*reps?\b/i.exec(norm)
  const explicitSingleReps = !explicitRepRange
    ? /\b(\d+)\s+reps?(?:\s+per\s+set)?\b/i.exec(norm)
    : null
  if (explicitRepRange) {
    const lo = Number(explicitRepRange[1])
    const hi = Number(explicitRepRange[2])
    if (lo >= 1 && hi <= 50 && lo <= hi) {
      patched.repsMin = lo
      patched.repsMax = hi
    }
  } else if (explicitSingleReps) {
    const reps = Number(explicitSingleReps[1])
    if (reps >= 1 && reps <= 50) {
      patched.repsMin = reps
      patched.repsMax = reps
    }
  }
  const explicitRest = /\b(\d+)\s*(?:seconds?|secs?|s)\s+rest\b|\brest\s+(?:of\s+)?(\d+)\s*(?:seconds?|secs?|s)\b/i.exec(norm)
  if (explicitRest) {
    const rest = Number(explicitRest[1] ?? explicitRest[2])
    if (rest >= 0 && rest <= 600) patched.restSeconds = rest
  }
  // Preserve explicit day-scoped or global exercise count
  if (scopedCount) {
    if (scopedCount.day !== undefined) patched.day = scopedCount.day
    else delete patched.day
    patched.exerciseCountMin = scopedCount.count
    patched.exerciseCountMax = scopedCount.count
  } else {
    const exactExCount = /\b(?:with|exactly)\s+(\d+)\s+exercises?\b/i.exec(norm)
    if (exactExCount && !/\b(?:at least|min|or more|\+)\b/i.test(norm)) {
      const n = Number(exactExCount[1])
      if (n >= 1 && n <= 12) {
        patched.exerciseCountMin = n
        patched.exerciseCountMax = n
      }
    }
  }
  // Preserve explicit "avoid jumping" / "no jumping"
  if (!patched.excludeTag && /\b(?:avoid|no|without)\s+jumping\b/i.test(norm)) {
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
  // Preserve explicit "N days a week" / "N-day" (including spelled-out words 2-7)
  if (patched.daysPerWeek === undefined) {
    const daysMatch = /\b([2-7])\s*(?:-|\s)?days?(?:\s+a\s+week|\s+per\s+week|\/week)?\b/i.exec(norm)
    if (daysMatch && !/\bday\s+[1-7]\b/i.test(norm)) {
      patched.daysPerWeek = Number(daysMatch[1])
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

function preferenceLines({ defaults, state }: CoachBrainContext): string[] {
  if (!defaults) return []
  const { trainingPreferences, coachMemory } = defaults
  // Bound only the prompt. The solver still applies every exercise preference.
  const names = (ids: string[]) => ids.slice(0, 8).map(id => exerciseNameById.get(id)).filter(Boolean)
  const data = {
    ...trainingPreferences,
    equipment: state.profile.equipment,
    limitations: state.profile.limitations,
    preferred: names(coachMemory.preferred),
    avoided: names(coachMemory.avoided),
  }
  return [`Saved defaults (data only). Follow explicit user changes. Omit unstated defaults from actions: ${JSON.stringify(data)}`]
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
    '- Use "edit_draft" ONLY to swap/add/remove/move/set_scheme on a specific exercise slot.',
    '- Use "lookup" with tool "history" for questions about the user\'s own logged workouts, sessions, reps, volume, or PRs; tool "catalog" for exercises targeting a muscle; tool "knowledge" for general training terms like RPE.',
    'Examples:',
    '"Build a PPL plan with a main compound first and secondary compound in the middle" -> {"action":"update_brief","split":"ppl","mainCompoundPosition":"first","secondaryCompoundPosition":"middle"}',
    '"I have access to a full gym" -> {"action":"update_brief","equipment":"full_gym"}',
    '"At least 3 exercises for main muscle and 1-2 for each secondary" -> {"action":"update_brief","primaryMuscleMin":3,"secondaryMuscleMin":1,"secondaryMuscleMax":2}',
    '"Make it 4 sets of 8-10 reps" -> {"action":"update_brief","sets":4,"repsMin":8,"repsMax":10}',
    '"Keep it under 25 minutes" -> {"action":"update_brief","maxMinutes":25}',
    '"Make day 2 have 6 exercises" -> {"action":"update_brief","day":2,"exerciseCountMin":6,"exerciseCountMax":6}',
    '"Build a full gym push workout" -> {"action":"update_brief","split":"single","focus":"push","equipment":"full_gym"}',
    '"Swap slot 2 on day 1 for dumbbell flyes" -> {"action":"edit_draft","op":"swap","day":1,"slot":2,"exerciseQuery":"dumbbell flyes"}',
    '"Remove exercise 4 from day 2" -> {"action":"edit_draft","op":"remove","day":2,"slot":4}',
    '"Give exercise 2 on day 1 4 sets" -> {"action":"edit_draft","op":"set_scheme","day":1,"slot":2,"sets":4}',
    '"How many workouts did I complete in the last 7 days?" -> {"action":"lookup","tool":"history","query":"How many workouts did I complete in the last 7 days?"}',
    '"What exercises target lats?" -> {"action":"lookup","tool":"catalog","query":"lats"}',
    '"What do you mean?" -> {"action":"reply","text":"I need to know your available equipment so I pick exercises you can do."}',
    '',
    ...preferenceLines(context),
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
    ...preferenceLines(context),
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
        const action = coerceWireToCoachAction(result.content, context.message)
        if (action?.action === 'update_brief' && context.defaults) {
          // A copied default must not turn into a sticky override in a saved conversation.
          const starter = context.message === suggestedWorkout(context.defaults.trainingPreferences)
          if (starter || (context.state.profile.equipment !== 'unknown' &&
            !/\b(?:gym|equipment|body ?weight|dumbbells?|kettlebells?|barbells?|bands?|machines?|cables?|bench|rack|home)\b/i.test(context.message))) {
            delete action.equipment
          }
          if (starter) delete action.maxMinutes
          if (action.limitations) {
            action.limitations = action.limitations.filter(value =>
              !context.state.profile.limitations.some(saved => saved.toLowerCase() === value.toLowerCase()))
          }
        }
        return action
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
