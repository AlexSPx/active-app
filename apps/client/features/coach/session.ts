import type { CoachRuntimeSession } from './runtime/types'

export const coachMaxOutputTokens = 1024
export const coachTurnTimeoutMs = 120_000

// A byte ceiling bounds transcript growth; exact tokenizer and template accounting requires native support.
export function boundedCoachSession(session: CoachRuntimeSession, maxBytes = 12000) {
  let bytes = 0
  const size = (value: unknown) => unescape(encodeURIComponent(JSON.stringify(value))).length + 32
  const add = (value: unknown) => {
    bytes += size(value)
  }
  const wrapped: CoachRuntimeSession = {
    async appendSystemMessage(message) {
      await session.appendSystemMessage(message)
    },
    async appendUserMessage(message) {
      add(message)
      await session.appendUserMessage(message)
    },
    async generate(request) {
      if (bytes > maxBytes)
        return {
          kind: 'failure',
          code: 'truncated',
          message: 'Conversation is full. Start a new conversation.',
        }
      const result = await session.generate(request)
      add(result)
      return result
    },
    cancel: () => session.cancel(),
    dispose: () => session.dispose(),
  }
  return { session: wrapped, isFull: () => bytes > maxBytes }
}
