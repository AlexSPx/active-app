import type { CoachRuntimeSession } from './runtime/types'

export const coachMaxOutputTokens = 1024
export const coachTurnTimeoutMs = 120_000

function utf8ByteLength(text: string): number {
  let length = 0
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i)
    if (code < 0x80) length += 1
    else if (code < 0x800) length += 2
    else if (code >= 0xd800 && code <= 0xdbff && i + 1 < text.length) {
      const next = text.charCodeAt(i + 1)
      if (next >= 0xdc00 && next <= 0xdfff) {
        length += 4
        i++
      } else {
        length += 3
      }
    } else length += 3
  }
  return length
}

// A byte ceiling bounds transcript growth; exact tokenizer and template accounting requires native support.
export function boundedCoachSession(session: CoachRuntimeSession, maxBytes = 12000) {
  let bytes = 0
  const size = (value: unknown) => utf8ByteLength(JSON.stringify(value) ?? '') + 32
  const add = (value: unknown) => {
    bytes += size(value)
  }
  const wrapped: CoachRuntimeSession = {
    async appendSystemMessage(message) {
      await session.appendSystemMessage(message)
    },
    async appendUserMessage(message) {
      await session.appendUserMessage(message)
      add(message)
    },
    async generate(request) {
      if (bytes > maxBytes)
        return {
          kind: 'failure',
          code: 'truncated',
          message: 'Conversation is full. Start a new conversation.',
        }
      const result = await session.generate(request)
      if (result.kind !== 'failure') add(result)
      return result
    },
    ...(session.reset
      ? {
          async reset() {
            await session.reset!()
            bytes = 0
          },
        }
      : {}),
    cancel: () => session.cancel(),
    dispose: () => session.dispose(),
  }
  return { session: wrapped, isFull: () => bytes > maxBytes }
}
