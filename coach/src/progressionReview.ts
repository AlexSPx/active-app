import { progressionDecision } from './progressionRule'
import { z } from 'zod'
import { historyExerciseFilter, resolveHistoryExercise } from './historyQuery'
import type { CoachHistoryRepository } from '../../apps/client/lib/repositories/CoachHistoryRepository'
import type { CoachProgressionExtractor } from './runtime/types'

const weight = z.number().positive().max(600).nullable()
const reps = z.number().int().positive().max(100).nullable()
export const progressionFactsSchema = z.strictObject({
  current_kg: weight,
  next_kg: weight,
  min_reps: reps,
  max_reps: reps,
  completed_reps: z.array(z.number().int().nonnegative().max(100)).min(1).max(30).nullable(),
  reps_in_reserve: z.number().int().nonnegative().max(20).nullable(),
})
type Facts = z.infer<typeof progressionFactsSchema>
const progressionFieldSchema = progressionFactsSchema.keyof()
type ProgressionField = z.infer<typeof progressionFieldSchema>
const unclearFieldSchema = z.union([progressionFieldSchema, z.literal('unspecified')])
type UnclearField = z.infer<typeof unclearFieldSchema>

const loggedSetsSchema = z.strictObject({
  recordId: z.string().min(1),
  exerciseId: z.string().min(1),
  setIndices: z.array(z.number().int().nonnegative()).min(1).max(30),
  fields: z
    .array(z.enum(['current_kg', 'completed_reps']))
    .min(1)
    .max(2),
})

export const progressionReviewSchema = z.strictObject({
  version: z.literal(1),
  kind: z.literal('progression_review'),
  exercise: z.string().min(1).max(120),
  facts: progressionFactsSchema,
  notice: z.string().nullable(),
  loggedSets: loggedSetsSchema.optional(),
  needsClarification: z.literal(true).optional(),
  unclearFields: z.array(unclearFieldSchema).min(1).max(7).optional(),
})

export function progressionReviewLines({
  facts,
  notice,
  loggedSets,
}: z.infer<typeof progressionReviewSchema>) {
  return [
    `Working weight: ${facts.current_kg ?? 'unknown'} kg. Next available weight: ${facts.next_kg ?? 'unknown'} kg.`,
    `Target reps: ${facts.min_reps ?? '?'}–${facts.max_reps ?? '?'}. Completed reps: ${facts.completed_reps?.join(', ') ?? 'unknown'}.`,
    `Reps in reserve: ${facts.reps_in_reserve ?? 'unknown'}.`,
    ...(loggedSets
      ? [
          'From your workout log: ' +
            loggedSets.fields
              .map((field) => (field === 'current_kg' ? 'working weight' : 'completed reps'))
              .join(', ') +
            '.',
        ]
      : []),
    ...(notice ? [notice] : []),
    'Check these values on the same weight basis. Reply with a correction or “confirm progression”. Use a direct edit to change a prefilled working weight or completed set.',
    'You can enter fields directly with “edit progression” followed by a JSON object, for example edit progression {"next_kg":39}.',
  ]
}

const emptyFacts: Facts = {
  current_kg: null,
  next_kg: null,
  min_reps: null,
  max_reps: null,
  completed_reps: null,
  reps_in_reserve: null,
}

const numberWords = [
  'zero',
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
]

const nextWeightName = String.raw`next(?: available)?(?: (?:stack(?: setting| option)?|setting|pin|load|weight|plate(?: combination)?|(?:dumbbell )?pair))?`
const weightNumber = String.raw`\d+(?:\.\d+)?`
const kgUnit = String.raw`\s*(?:kg|kilos?|kilograms?)\b`
const kgAmount = String.raw`(?<![\d.,+−-])(${weightNumber})${kgUnit}`
const nextWeightPatterns = [
  new RegExp(String.raw`\b${nextWeightName}(?:\s+(?:is (?:actually )?|was |would be )|:\s*)${kgAmount}`, 'g'),
  new RegExp(String.raw`\bmaking the ${nextWeightName} ${kgAmount}`, 'g'),
  new RegExp(
    String.raw`\b(?:lightest increase|first available step up) would take me to ${kgAmount}`,
    'g'
  ),
  new RegExp(
    String.raw`\b${kgAmount}\s+(?:next|is (?:the ${nextWeightName}|the first available step up))\b`,
    'g'
  ),
]

const workingWeightName = String.raw`(?:working|current|last|used) (?:weight|load)`
const firstPerson = String.raw`(?:^\s*|\bi\s+(?:actually\s+)?)`
const usedWeight = String.raw`${firstPerson}(?:used|lifted|did|pushed|pulled|squatted|pressed|curled|rowed|benched|deadlifted|worked (?:at|with)|trained (?:at|with))(?:\s+(?:at|with))?\s+`
const workingWeightSubject = new RegExp(
  String.raw`\b${workingWeightName}\b|\bwhat (?:weight|load) i (?:used|lifted)\b|${usedWeight}[+-]?\d+(?:[.,]\d+)?\s*(?:kg|kilos?|kilograms?|lbs?|pounds?)\b`
)
const weightBeforeReps = String.raw`(?:\b${workingWeightName}(?:\s+(?:is|was)|:)?\s+|${usedWeight})`
const workingWeightPatterns = [
  new RegExp(String.raw`${weightBeforeReps}${kgAmount}`, 'g'),
  new RegExp(
    String.raw`${firstPerson}(?:did|completed|got|hit|managed) \d+(?: sets? of \d+)? reps? (?:at|with) ${kgAmount}`,
    'g'
  ),
]
const repSequence = String.raw`(\d+(?:\s*(?:,\s*(?:and\s+)?|\s+and\s+|/)\s*\d+)*)`
const repSequenceEnd = String.raw`(?!\d|[.,]\d)(?=\s+(?:reps?\b|at\b|with\b)|[.!?;]|,\s*(?!\d)|$)`
const completedRepPatterns = [
  new RegExp(
    String.raw`${weightBeforeReps}${weightNumber}${kgUnit}\s*(?:(?:per (?:hand|side)|each|total)\s+)?for\s+(?:sets of\s+)?\[?${repSequence}\]?${repSequenceEnd}`,
    'g'
  ),
  new RegExp(
    String.raw`\b(?:completed (?:reps?(?: per set)?|sets?(?: of)?)(?: were| was)?|reps? per set were)\s+\[?${repSequence}\]?${repSequenceEnd}`,
    'g'
  ),
  new RegExp(
    String.raw`${firstPerson}(?:completed|got|hit|managed|did)\s+${repSequence}(?![\d.,])\s+reps?\b`,
    'g'
  ),
]
const unclearWording =
  /\b(?:if|maybe|might|possibly|either|could be|may be|i think|i guess|about|around|roughly|pretend|hypothetically|imagine|suppose|is not|isn['’]t|was not|wasn['’]t|did not (?:use|do)|didn['’]t (?:use|do)|(?:plan|hope|want|expect) to|will|would (?:use|do))\b|\?\s*$/
const withdrawnWording =
  /\b(?:ignore|forget|forgot|withdraw|wrong|unknown|not sure|don['’]t (?:know|remember)|(?:did(?:n['’]t| not)|haven['’]t|have not) (?:check(?:ed)?|track(?:ed)?|record(?:ed)?)|no estimate|need to check|need to confirm)\b/
const unsupportedWeightUnit = /\b\d+(?:\.\d+)?\s*(?:lbs?|pounds?)\b/
const alternativeValue = /\bor\s+(?:\d+|zero|one|two|three|four|five|six|seven|eight|nine|ten)\b/
const weightInterval =
  /\b(?:kg|kilos?|kilograms?)(?:\s+(?:per (?:hand|side)|each|total))?\s+to\s+\d/
const reserveInterval = /\brir(?: was| is)?\s+\d+\s*(?:to|[-–])\s*\d/
const rangePattern =
  /\b(?:(?:rep )?target(?: range| reps?)?(?:\s+(?:is|was|are)|:)|aiming for|rep range(?:\s+(?:is|was)|:))\s+(\d+)\s*(?:to|[-–])\s*(\d+)(?!\d|[.,]\d)/g
const reserveNumber = String.raw`(?<![\d.,+−-])(\d+|zero|one|two|three|four|five|six|seven|eight|nine|ten|no)`
const reservePatterns = [
  new RegExp(
    String.raw`\b${reserveNumber}\s*(?:reps?\s+)?(?:in reserve|rir|left|spare|in the tank|more reps? on the last set)\b`,
    'g'
  ),
  new RegExp(
    String.raw`\b(?:could have done another|could have squeezed out|(?:rir|reps? in reserve)(?:\s+(?:was|is)|:)?)\s+${reserveNumber}\b(?![.,]\d)`,
    'g'
  ),
]

function readProgressionDetails(message: string) {
  const normalized = message
    .toLowerCase()
    .replace(/\bscratch that next (?:load|weight)[;,]\s*it is actually\b/g, 'the next weight is')
  const clauses = normalized.split(
    /(?<=[.!?;])\s+|,?\s+but\s+|,?\s+and\s+(?=i\b|(?:the )?next\b)|,\s+(?=(?:my )?(?:new )?(?:rep )?target\b|(?:the )?next\b)/
  )
  const evidence: { [K in ProgressionField]: Facts[K][] } = {
    current_kg: [],
    next_kg: [],
    min_reps: [],
    max_reps: [],
    completed_reps: [],
    reps_in_reserve: [],
  }
  const unclear = new Set<UnclearField>()
  function observe<K extends ProgressionField>(
    field: K,
    mentioned: boolean,
    values: Facts[K][],
    withdrawn: boolean,
    ambiguous: boolean
  ) {
    if (!mentioned && values.length === 0) return
    if (withdrawn) evidence[field].push(null)
    else if (ambiguous || values.length === 0) unclear.add(field)
    else evidence[field].push(...values)
  }

  for (const clause of clauses) {
    const withdrawn = withdrawnWording.test(clause)
    const ambiguous = unclearWording.test(clause) || alternativeValue.test(clause)
    const unsupportedUnit = unsupportedWeightUnit.test(clause)
    const nextMention =
      /\bnext (?:is|available|stack|setting|pin|load|weight|plate|pair|dumbbell)\b/.test(clause)
    const next = nextWeightPatterns.flatMap((pattern) =>
      [...clause.matchAll(pattern)].map((match) => Number(match[1]))
    )
    observe(
      'next_kg',
      nextMention,
      next,
      withdrawn,
      ambiguous || unsupportedUnit || weightInterval.test(clause)
    )

    const currentMention = workingWeightSubject.test(clause)
    const current = workingWeightPatterns.flatMap((pattern) =>
      [...clause.matchAll(pattern)].map((match) => Number(match[1]))
    )
    observe(
      'current_kg',
      currentMention,
      current,
      withdrawn,
      ambiguous || unsupportedUnit || weightInterval.test(clause)
    )

    const completedMention =
      /\b(?:completed (?:sets?|reps?)|(?:sets?|reps?) (?:i (?:did|got|completed)|completed))\b/.test(
        clause
      )
    const completed = completedRepPatterns.flatMap((pattern) =>
      [...clause.matchAll(pattern)].map((match) => (match[1].match(/\d+/g) ?? []).map(Number))
    )
    observe('completed_reps', completedMention, completed, withdrawn, ambiguous || unsupportedUnit)

    const rangeMention = /\b(?:(?:rep )?target(?: range| reps?)?|rep range)\b/.test(clause)
    const ranges = [...clause.matchAll(rangePattern)]
    observe(
      'min_reps',
      rangeMention,
      ranges.map((match) => Number(match[1])),
      withdrawn,
      ambiguous
    )
    observe(
      'max_reps',
      rangeMention,
      ranges.map((match) => Number(match[2])),
      withdrawn,
      ambiguous
    )

    const reserveMention =
      /\b(?:rir|in reserve|reps? (?:were |was )?(?:left|spare)|how many reps|in the tank)\b/.test(
        clause
      )
    const reserve = reservePatterns.flatMap((pattern) =>
      [...clause.matchAll(pattern)].map((match) => {
        if (match[1] === 'no') return 0
        const word = numberWords.indexOf(match[1])
        return word >= 0 ? word : Number(match[1])
      })
    )
    observe(
      'reps_in_reserve',
      reserveMention,
      reserve,
      withdrawn,
      ambiguous || reserveInterval.test(clause)
    )
  }

  const patch: Partial<Facts> = {}
  function apply<K extends ProgressionField>(field: K) {
    const [first, ...rest] = evidence[field]
    if (first === undefined || unclear.has(field)) return
    if (
      rest.some((value) => JSON.stringify(value) !== JSON.stringify(first)) ||
      !progressionFactsSchema.shape[field].safeParse(first).success
    ) {
      unclear.add(field)
      return
    }
    patch[field] = first
  }
  for (const field of progressionFieldSchema.options) apply(field)
  return { patch, unclear }
}

export async function readLoggedProgression(
  exercise: string,
  readHistory: CoachHistoryRepository['readHistory'],
  now: Date
) {
  const end = new Date(now.getTime() + 1).toISOString()
  const result = await readHistory({
    interval: { start: new Date(now.getTime() - 90 * 86400000).toISOString(), end },
    exercise: historyExerciseFilter(exercise),
  })
  if (result.kind !== 'success') return
  const [latest, second] = [...result.records].sort((a, b) => b.timestamp - a.timestamp)
  const [entry] = latest?.exercises ?? []
  if (
    !entry?.exerciseId ||
    latest.timestamp === second?.timestamp ||
    latest.exercises.length !== 1 ||
    entry.repetitions.length === 0 ||
    entry.repetitions.length !== entry.weightsKg.length ||
    !entry.weightsKg.every((load) => load === entry.weightsKg[0])
  ) return

  const logged = progressionFactsSchema.safeParse({
    ...emptyFacts,
    current_kg: entry.weightsKg[0],
    completed_reps: entry.repetitions,
  })
  if (!logged.success) return
  return {
    facts: logged.data,
    loggedSets: {
      recordId: latest.id,
      exerciseId: entry.exerciseId,
      setIndices: entry.repetitions.map((_, index) => index),
      fields: ['current_kg', 'completed_reps'],
    } satisfies NonNullable<z.infer<typeof progressionReviewSchema>['loggedSets']>,
  }
}

const loadIntent = /^(?:(?:what (?:dumbbell )?(?:weight|load)|how much weight) (?:should|can|could) i (?:use|lift|start with)|what (?:weight|load) (?:would|do) you recommend(?: i use)?|what(?:'s| is) the best (?:weight|load)|(?:pick|choose|recommend) (?:a |the )?(?:starting )?(?:weight|load)|what should each dumbbell weigh)(?=$| )/i
const loadRepTarget = /^(?:for (?:sets of )?(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)(?: (?:clean |controlled )?reps?)?)(?= |$)/i
const unnamedLoadContext = /^(?:next (?:session|time)|today|tomorrow)?$/i
const loadContext = /^(?:i want to do (?:sets of )?(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)(?: reps?)?(?: and i? ?haven't logged (?:that|the) lift)?|i (?:haven't|have not) logged (?:that|the) lift|that (?:press|lift|exercise) is new to my log)$/i
const blankLoadContext = /^(?:the log has my reps for|i logged (?:my |the )?reps for) (.{1,120}),? but i (?:left the (?:weight|load) blank|did(?:n't| not) log the (?:weight|load))$/i
const statedLoad = /^(?<load>(?:i (?:used|lifted|worked at|trained with)|my (?:working|current|last) (?:load|weight) (?:is|was)) \d+(?:\.\d+)?\s*(?:kg|kilos?|kilograms?|lbs?|pounds?)(?: (?:each|per hand|total))?)(?: for \d+ reps?)?(?: (?:for|on) (?<exercise>[^.!?]+?))?[.!]?$/i

export function loadRequestWithoutStatedBaseline(message: string, prior: string[]) {
  if (message.length > 500) return
  const parts = message.trim().replace(/’/g, "'").split(/[.!?](?=\s|$)/).map(part => part.trim()).filter(Boolean)
  if (parts.length > 3) return
  const questions = parts.filter(part => loadIntent.test(part))
  if (questions.length !== 1) return
  const remainder = questions[0].replace(loadIntent, '').trim().replace(loadRepTarget, '').trim()
  const named = /^(?:for|on) (?:my (?:next )?|the )?(.{1,120}?)$/i.exec(remainder)?.[1]
    ?.replace(/(?: (?:session|today|tomorrow|next time|next session)| for (?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve) reps?)+$/i, '')
  const context = parts.filter(part => part !== questions[0])
  const blank = context.map(part => blankLoadContext.exec(part)?.[1]?.replace(/,$/, '')).find(Boolean)
  const name = named ?? (unnamedLoadContext.test(remainder) ? blank : undefined)
  if (!name) return
  const exercise = resolveHistoryExercise(name)
  if (exercise.kind !== 'match') return
  if (blank && resolveHistoryExercise(blank).kind !== 'match') return

  const statements = context.filter(part => statedLoad.test(part))
  if (statements.length > 1 || context.some(part => !statedLoad.test(part) && !loadContext.test(part) && !blankLoadContext.test(part))) return
  const statement = statements[0]
  const baseline = statedLoad.exec(statement ?? prior.at(-1)?.trim() ?? '')?.groups
  if (baseline) {
    const namedBaseline = baseline.exercise ? resolveHistoryExercise(baseline.exercise) : undefined
    if ((!namedBaseline && statement) ||
        (namedBaseline?.kind === 'match' && namedBaseline.exercise.id === exercise.exercise.id)) {
      const load = baseline.load.replace(/^my /i, '')
      const details = readProgressionDetails(load)
      if (details.patch.current_kg != null) return
      if (/\b(?:lbs?|pounds?)\b/i.test(load)) {
        const amount = Number(/\d+(?:\.\d+)?/.exec(load)?.[0])
        if (Number.isFinite(amount) && amount > 0) return
      }
    }
  }
  return exercise.exercise.name
}

export async function runProgressionReview(input: {
  message: string
  previous?: z.infer<typeof progressionReviewSchema>
  extract: CoachProgressionExtractor
  readHistory: CoachHistoryRepository['readHistory']
  signal: AbortSignal
  now: Date
}) {
  const { message, previous, extract, readHistory, signal, now } = input
  const start = /^review (?:my )?progression for ([^\n:?!]{1,120})(?:\s*[:\n]\s*([\s\S]*))?$/i.exec(
    message.trim()
  )
  if (!start && !previous) return
  const exercise = start?.[1].trim().replace(/[.!?]+$/, '').trim() ?? previous?.exercise
  if (!exercise) return
  let facts = start ? emptyFacts : (previous?.facts ?? emptyFacts)
  let loggedSets = start ? undefined : previous?.loggedSets
  const unclear = new Set<UnclearField>(
    start ? [] : (previous?.unclearFields ?? (previous?.needsClarification ? ['unspecified'] : []))
  )
  const draft = (notice: string | null = null) => ({
    version: 1 as const,
    kind: 'progression_review' as const,
    exercise,
    facts,
    notice,
    ...(loggedSets ? { loggedSets } : {}),
    ...(unclear.size ? { needsClarification: true as const, unclearFields: [...unclear] } : {}),
  })
  if (!start && /^confirm progression[.!]?$/i.test(message.trim())) {
    if (unclear.size) return draft('Please resolve the unclear correction before confirming.')
    const {
      current_kg: current,
      next_kg: next,
      min_reps: low,
      max_reps: high,
      completed_reps: completed,
      reps_in_reserve: reserve,
    } = facts
    if (
      current === null ||
      next === null ||
      low === null ||
      high === null ||
      completed === null ||
      reserve === null
    )
      return draft('Fill in the unknown fields before confirming.')
    if (low > high || next <= current)
      return draft(
        'Check that the minimum reps do not exceed the maximum and the next weight is higher than the working weight.'
      )
    const decision = progressionDecision(completed, low, high, reserve, current, next)
    const text =
      decision === 'below_target' || decision === 'too_hard'
        ? `Hold at ${current} kg and repeat the current rep range.`
        : decision === 'add_rep'
          ? `Keep ${current} kg and aim to add one rep to a set below ${high}.`
          : decision === 'increase'
            ? `Try ${next} kg at the low end of your ${low}–${high} rep range.`
            : `Hold at ${current} kg. The next available load is more than 15% higher.`
    return {
      version: 1 as const,
      kind: 'answer' as const,
      blocks: [
        {
          kind: 'text' as const,
          text,
          evidence: loggedSets ? [{ kind: 'record' as const, id: loggedSets.recordId }] : [],
        },
      ],
      limitations: [],
    }
  }
  if (!start && /^cancel progression[.!]?$/i.test(message.trim()))
    return {
      version: 1 as const,
      kind: 'clarification' as const,
      question: 'Progression review cancelled. Start a new review when you are ready.',
    }

  if (start) {
    const logged = await readLoggedProgression(exercise, readHistory, now)
    if (logged) ({ facts, loggedSets } = logged)
  }

  function applyPatch(patch: Partial<Facts>) {
    facts = { ...facts, ...patch }
    for (const field of progressionFieldSchema.options) {
      if (field in patch) unclear.delete(field)
    }
    if (Object.keys(patch).length > 0) unclear.delete('unspecified')
    if (loggedSets) {
      const fields = loggedSets.fields.filter((field) => !(field in patch))
      loggedSets = fields.length ? { ...loggedSets, fields } : undefined
    }
  }

  const correction = start ? start[2]?.trim() : message.trim()
  if (!correction) return draft()
  if (/^edit progression(?:\s|$)/i.test(correction)) {
    try {
      const patch = progressionFactsSchema
        .partial()
        .parse(JSON.parse(correction.replace(/^edit progression\s*/i, '')))
      if (Object.keys(patch).length === 0) return draft('Enter at least one field to edit.')
      applyPatch(patch)
      return draft()
    } catch {
      return draft('The edit could not be read. Check the field names and values.')
    }
  }

  const details = readProgressionDetails(correction)
  const { current_kg: current, completed_reps: completed, ...otherFacts } = details.patch
  const loggedCurrent = loggedSets?.fields.includes('current_kg')
  const loggedCompleted = loggedSets?.fields.includes('completed_reps')
  const changesLoggedCurrent =
    loggedCurrent && current !== undefined && current !== facts.current_kg
  const changesLoggedCompleted =
    loggedCompleted &&
    completed !== undefined &&
    JSON.stringify(completed) !== JSON.stringify(facts.completed_reps)
  if (start && (changesLoggedCurrent || changesLoggedCompleted)) {
    facts = { ...facts, current_kg: null, completed_reps: null }
    loggedSets = undefined
  }
  applyPatch(otherFacts)
  if (!start) {
    if (changesLoggedCurrent && current !== null) details.unclear.add('current_kg')
    else if (current !== undefined) {
      if (loggedCurrent && current !== null) unclear.delete('current_kg')
      else applyPatch({ current_kg: current })
    }
    if (changesLoggedCompleted && completed !== null) details.unclear.add('completed_reps')
    else if (completed !== undefined) {
      if (loggedCompleted && completed !== null) unclear.delete('completed_reps')
      else applyPatch({ completed_reps: completed })
    }
  }
  for (const field of details.unclear) unclear.add(field)
  if (
    Object.keys(details.patch).length === 0 &&
    (!start || /\b(?:actually|correction|scratch that|make that)\b/i.test(correction)) &&
    details.unclear.size === 0
  )
    unclear.add('unspecified')
  if (unclear.size) return draft('Please name the field you want to change and its new value.')
  if (!start || (facts.current_kg !== null && facts.completed_reps !== null)) return draft()

  let content: unknown
  try {
    const result = await extract(
      'Extract progression facts from the user messages. Use the latest correction. Current weight is the one used for the reported sets. Keep kg per hand when stated. Only include completed reps, not planned reps. Treat reps left or in the tank as reps in reserve. Use null for every missing field. Return JSON only.\n' +
        JSON.stringify(correction),
      { finalResponseSchema: z.toJSONSchema(progressionFactsSchema), maxOutputTokens: 256, signal }
    )
    if (result.kind === 'final') content = result.content
  } catch {
    if (signal.aborted) throw signal.reason
  }
  const parsed = progressionFactsSchema.safeParse(content)
  if (!parsed.success)
    return draft('Automatic prefill was unavailable. You can enter the values directly.')

  const extracted = parsed.data
  // The extractor can interpret a reported set, but only the user's text can supply its values.
  facts = {
    ...facts,
    current_kg: facts.current_kg ?? (current === extracted.current_kg ? current : null),
    completed_reps:
      facts.completed_reps ??
      (completed && JSON.stringify(completed) === JSON.stringify(extracted.completed_reps)
        ? completed
        : null),
  }
  return draft()
}
