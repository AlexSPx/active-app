import { z } from 'zod'
import type { CoachRuntimeSession } from './runtime/types'
import { coachInstructions } from './prompts'

const routeSchema = z.object({
  intent: z.enum(['other', 'easy', 'missed', 'shorten', 'swap', 'technique', 'progress', 'pain']),
})
export type ReportedReserve = { reps: number; atLeast: boolean }
export type LiveRoute = (z.infer<typeof routeSchema> | { intent: 'clarify' | 'hold' }) & {
  exercise: number
  reserve?: ReportedReserve
}

function reportedReserve(text: string): ReportedReserve | undefined {
  const match =
    /^(?:(?:i (?:had|have|still had|still have)|there were|i could(?:'ve| have) (?:done|managed)) )?(at least )?(\d{1,2}|zero|one|two|three|four|five|six|seven|eight|nine|ten) (?:more |clean )?(?:rir|reps? (?:in (?:reserve|the tank)|left)|more reps?)(?: on (?:that|my last|the last) set)?[.!]*$/i.exec(
      text
    )
  if (!match) return
  const words = [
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
  const reps = /^\d+$/.test(match[2]) ? Number(match[2]) : words.indexOf(match[2].toLowerCase())
  if (reps <= 20) return { reps, atLeast: !!match[1] }
}

export function exercisePosition(message: string, exercises: { name: string }[]) {
  const tokens = (s: string) =>
    s
      .toLowerCase()
      .match(/[a-z0-9]+/g)
      ?.map((w) => w.replace(/sses$/, 'ss').replace(/([^s])s$/, '$1')) ?? []
  const words = new Set(tokens(message))
  const scores = exercises.map(
    (item) =>
      tokens(item.name).filter(
        (w) =>
          w.length >= 3 &&
          ![
            'the',
            'and',
            'with',
            'one',
            'two',
            'arm',
            'bar',
            'body',
            'over',
            'back',
            'stand',
            'sit',
            'flat',
            'up',
          ].includes(w) &&
          words.has(w)
      ).length
  )
  const best = Math.max(0, ...scores)
  if (!best) return 0
  return scores.indexOf(best) === scores.lastIndexOf(best) ? scores.indexOf(best) + 1 : -1
}

export async function interpretLiveMessage(
  message: string,
  exercises: { name: string }[],
  getSession: () => Promise<CoachRuntimeSession>,
  signal: AbortSignal
): Promise<LiveRoute | null> {
  const exercise = exercisePosition(message, exercises)
  if (
    /\b(?:hurts?|painful|sharp pain|dizzy|lightheaded|numbness|in pain|pain in my)\b/i.test(message)
  )
    return { intent: 'pain', exercise }
  const text = message.trim().replace(/\s+/g, ' ')
  if (/^(?:(?:the|my) last|that|this) set (?:felt|was)[.!…]*$/i.test(text))
    return { intent: 'clarify', exercise }
  const reserve = reportedReserve(text)
  if (reserve) return { intent: reserve.reps >= 3 ? 'easy' : 'hold', exercise, reserve }
  const session = await getSession()
  if (session.reset) {
    await session.reset()
    await session.appendSystemMessage(coachInstructions)
  }
  await session.appendUserMessage(
    [
      'Classify the last user message during a live workout. Output one JSON intent. Examples:',
      'I still had a bunch of reps in the tank -> {"intent":"easy"}',
      'That felt too light, increase the challenge -> {"intent":"easy"}',
      'Only got 5 of the planned 8, struggled to finish -> {"intent":"missed"}',
      'The weight is too heavy -> {"intent":"missed"}',
      'I need to get out of here soon, cut some sets -> {"intent":"shorten"}',
      'All the benches are occupied, any alternatives? -> {"intent":"swap"}',
      'How do I perform this movement correctly? -> {"intent":"technique"}',
      'How much of this session is left? -> {"intent":"progress"}',
      'My knee hurts -> {"intent":"pain"}',
      'Build a workout, edit a draft, check history, general questions or anything else -> {"intent":"other"}',
      JSON.stringify(message) + ' ->',
    ].join('\n')
  )
  const output = await session.generate({
    finalResponseSchema: z.toJSONSchema(routeSchema),
    maxOutputTokens: 48,
    signal,
  })
  if (output.kind !== 'final' || signal.aborted) return null
  const parsed = routeSchema.safeParse(output.content)
  if (!parsed.success) return null
  let { intent } = parsed.data
  if (
    intent === 'other' &&
    exercise > 0 &&
    /\b(?:how (?:to|do i|should i) (?:do|perform|execute)|form cues|technique)\b/i.test(message)
  )
    intent = 'technique'
  if (
    intent === 'other' &&
    exercise > 0 &&
    /\b(?:occupied|taken|in use|camping|busy|broken)\b/i.test(message)
  )
    intent = 'swap'
  if (
    intent === 'pain' &&
    /^(?:i )?(?:barely|only) (?:got|managed|did) [a-z0-9]+ (?:out of|of) [a-z0-9]+(?: on [a-z ]+)?[.!]?(?: what do i do now\?)?$/i.test(
      message
    ) &&
    !/\b(?:pain|injur\w*|ache\w*|sick|dizz\w*)\b/i.test(message)
  )
    intent = 'missed'
  if (
    intent === 'easy' &&
    !/\b(?:not|never|didn.t|wasn.t|couldn.t|without|less than)\b/i.test(text)
  ) {
    const reports = text.match(
      /\b(?:at least )?(?:\d{1,2}|zero|one|two|three|four|five|six|seven|eight|nine|ten) (?:more |clean )?(?:rir|reps? (?:in (?:reserve|the tank)|left))\b/gi
    )
    const stated = reports?.length === 1 ? reportedReserve(reports[0]) : undefined
    if (stated) return { intent: stated.reps >= 3 ? 'easy' : 'hold', exercise, reserve: stated }
  }
  return { intent, exercise }
}
