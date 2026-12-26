import { activeCoachModel } from '../../../features/coach/runtime/modelManifest'
import type { CoachGenerationResult } from '../../../features/coach/runtime/types'
import { boundedCoachSession, coachTurnTimeoutMs } from '../../../features/coach/session'
import { runCoachV2Turn } from '../../../features/coach/v2/coachLoop'
import { createLocalCoachBrain } from '../../../features/coach/v2/localCoachBrain'
import type {
  CoachAction,
  CoachBrain,
  CoachBrainContext,
  CoachState,
} from '../../../features/coach/v2/types'
import { createLlamaServerSession } from '../llamaServer'

export type Server = { port: number; seed: number }
const now = new Date('2026-10-19T12:00:00Z')
export async function turn(
  state: CoachState,
  message: string,
  expected: CoachAction | null,
  server?: Server,
  history: CoachBrainContext['history'] = [],
  sessions = 0
) {
  const start = performance.now()
  const signal = AbortSignal.timeout(coachTurnTimeoutMs)
  const generations: CoachGenerationResult[] = []
  const runtime = () =>
    createLlamaServerSession({
      port: server!.port,
      seed: server!.seed,
      settings: activeCoachModel.settings,
    })
  let current = server ? runtime() : undefined
  const { session } = boundedCoachSession({
    appendSystemMessage: (m) => current!.appendSystemMessage(m),
    appendUserMessage: (m) => current!.appendUserMessage(m),
    async generate(request) {
      const result = await current!.generate(request)
      generations.push(result)
      return result
    },
    async reset() {
      await current!.dispose()
      current = runtime()
    },
    cancel: async () => current?.cancel(),
    dispose: async () => current?.dispose(),
  })
  let action: CoachAction | null = null
  let observations: string[] = []
  const local = createLocalCoachBrain({ getSession: async () => session, signal })
  const brain: CoachBrain = {
    async act(ctx) {
      action = server ? await local.act(ctx) : expected
      return action
    },
    async narrate(ctx) {
      observations = ctx.observations ?? []
      return server ? local.narrate(ctx) : null
    },
  }
  const result = await runCoachV2Turn({
    state,
    message,
    history,
    signal,
    brain,
    isCurrentProfile: () => true,
    now: () => now,
    async readHistory({ interval, exercise }) {
      const records = Array.from({ length: sessions + 1 }, (_, i) => ({
        id: String(i),
        timestamp: now.getTime() - (i === sessions ? 40 : i + 1) * 86400000,
        exercises: [
          {
            exerciseId: 'squat',
            name: 'Squat',
            repetitions: [10],
            weightsKg: [20],
            durationSeconds: null,
          },
        ],
      }))
      return {
        kind: 'success',
        limitations: [],
        records: records.filter(
          (r) =>
            !exercise &&
            r.timestamp >= Date.parse(interval.start) &&
            r.timestamp < Date.parse(interval.end)
        ),
      }
    },
  }).finally(() => session.dispose())
  const outage = generations.find((g) => g.kind === 'failure' && g.code === 'runtime_error')
  if (outage?.kind === 'failure') throw Error(outage.message)
  const first = generations[0]
  const raw = server ? (first?.kind === 'final' ? first.content : null) : expected
  const response = result.kind === 'response' ? result.response : undefined
  const text =
    response?.kind === 'answer'
      ? response.blocks.map((b) => (b.kind === 'text' ? b.text : '')).join(' ')
      : response?.kind === 'clarification'
        ? response.question
        : response?.kind === 'cannot_fulfill'
          ? response.reason
          : response && 'coachMessage' in response
            ? (response.coachMessage ?? '')
            : ''
  return {
    message,
    raw,
    action,
    observations,
    generations,
    result,
    text,
    elapsedMs: Math.round(performance.now() - start),
  }
}
export type Trace = Awaited<ReturnType<typeof turn>>
