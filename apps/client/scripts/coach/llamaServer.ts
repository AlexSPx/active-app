import { z } from 'zod'
import type { CoachGenerationResult, CoachRuntimeSession } from '../../features/coach/runtime/types'

type ChatMessage = { role: 'system' | 'user' | 'assistant'; content: string }

const templateResult = z.object({ prompt: z.string().min(1) })
const tokenizeResult = z.object({ tokens: z.array(z.number().int()) })
const completionResult = z.object({
  content: z.string(),
  stop_type: z.enum(['eos', 'limit', 'word']),
  truncated: z.boolean(),
})

export function createLlamaServerSession({
  port,
  intentPort,
  mergeAdjacentUserTurns,
  seed,
  settings,
  onCompletion,
}: {
  port: number
  intentPort?: number
  mergeAdjacentUserTurns?: boolean
  seed: number
  settings: { contextTokens: number; temperature: number }
  onCompletion?: (completion: z.infer<typeof completionResult>) => void
}): CoachRuntimeSession {
  const messages: ChatMessage[] = []
  let active: AbortController | undefined
  let disposed = false

  async function post(
    port: number,
    path: string,
    body: object,
    signal: AbortSignal
  ): Promise<unknown> {
    let response: Response
    try {
      response = await fetch(`http://127.0.0.1:${port}${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        redirect: 'error',
        signal,
      })
    } catch (error) {
      if (signal.aborted) throw error
      throw new Error(`Could not reach llama-server on 127.0.0.1:${port}.`)
    }
    if (!response.ok) {
      throw new Error(
        `llama-server ${path} returned ${response.status}: ${(await response.text()).slice(0, 500)}`
      )
    }
    return response.json()
  }

  return {
    async appendSystemMessage(content) {
      messages[0] = { role: 'system', content }
    },
    async appendUserMessage(content) {
      const last = messages.at(-1)
      if (mergeAdjacentUserTurns && last?.role === 'user') {
        last.content += '\n\n' + content
      } else {
        messages.push({ role: 'user', content })
      }
    },
    async generate(request): Promise<CoachGenerationResult> {
      if (active || disposed) {
        return {
          kind: 'failure',
          code: 'runtime_error',
          message: 'Session is not ready for generation.',
        }
      }
      active = new AbortController()
      const signal = AbortSignal.any([request.signal, active.signal])
      const properties =
        'properties' in request.finalResponseSchema
          ? request.finalResponseSchema.properties
          : undefined
      const generationPort =
        intentPort !== undefined &&
        properties &&
        typeof properties === 'object' &&
        'intent' in properties
          ? intentPort
          : port
      try {
        const { prompt } = templateResult.parse(
          await post(
            generationPort,
            '/apply-template',
            {
              messages,
              chat_template_kwargs: { enable_thinking: false },
            },
            signal
          )
        )
        const { tokens } = tokenizeResult.parse(
          await post(generationPort, '/tokenize', { content: prompt, add_special: false }, signal)
        )
        // Match the mobile session's allowance for tokens added by the runtime.
        if (tokens.length + 8 + request.maxOutputTokens > settings.contextTokens) {
          return {
            kind: 'failure',
            code: 'truncated',
            message: 'Prompt and output exceed the context budget.',
          }
        }
        const completion = completionResult.parse(
          await post(
            generationPort,
            '/completion',
            {
              prompt,
              json_schema: request.finalResponseSchema,
              n_predict: request.maxOutputTokens,
              temperature: settings.temperature,
              seed,
            },
            signal
          )
        )
        onCompletion?.(completion)
        signal.throwIfAborted()
        if (completion.truncated || completion.stop_type === 'limit') {
          return {
            kind: 'failure',
            code: 'truncated',
            message: 'Generation exceeded its context or output budget.',
          }
        }

        messages.push({ role: 'assistant', content: completion.content })
        try {
          const content: unknown = JSON.parse(completion.content)
          return { kind: 'final', content }
        } catch {
          return { kind: 'invalid_final' }
        }
      } catch (error) {
        if (signal.aborted) {
          return {
            kind: 'failure',
            code: 'cancelled',
            message: 'Generation was interrupted or timed out.',
          }
        }
        return {
          kind: 'failure',
          code: 'runtime_error',
          message: error instanceof Error ? error.message : 'Local inference failed.',
        }
      } finally {
        active = undefined
      }
    },
    async cancel() {
      active?.abort()
    },
    async dispose() {
      disposed = true
      active?.abort()
      messages.length = 0
    },
  }
}
