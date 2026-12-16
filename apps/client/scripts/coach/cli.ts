/// <reference types="node" />

import { parseArgs } from 'node:util'
import { coachInstructions } from '../../features/coach/prompts'
import { activeCoachModel } from '../../features/coach/runtime/modelManifest'
import { boundedCoachSession, coachMaxOutputTokens, coachTurnTimeoutMs } from '../../features/coach/session'
import { runCoachV2Turn } from '../../features/coach/v2/coachLoop'
import { createLocalCoachBrain } from '../../features/coach/v2/localCoachBrain'
import type { CoachState } from '../../features/coach/v2/types'
import { createLlamaServerSession } from './llamaServer'

const usage = `Usage: bun run scripts/coach/cli.ts [--port PORT] [--seed SEED] PROMPT [FOLLOW_UP ...]
       bun run scripts/coach/cli.ts --model-info

Send each prompt through Coach V2 using a local llama-server on 127.0.0.1 (default port 18081).
Prints one JSON line per turn.`

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      port: { type: 'string', default: '18081' },
      seed: { type: 'string', default: '42' },
      'model-info': { type: 'boolean', default: false },
      help: { type: 'boolean', default: false },
    },
  })

  if (values.help) {
    console.log(usage)
    return
  }
  if (values['model-info']) {
    console.log(JSON.stringify(activeCoachModel, null, 2))
    return
  }
  if (!positionals.length) {
    console.error(usage)
    process.exitCode = 1
    return
  }

  const port = Number(values.port)
  const seed = Number(values.seed)
  const serverSession = createLlamaServerSession({
    port,
    seed,
    settings: activeCoachModel.settings,
  })
  const bounded = boundedCoachSession(serverSession)
  await bounded.session.appendSystemMessage(coachInstructions)

  let state: CoachState | undefined
  const history: { role: 'user' | 'coach'; text: string }[] = []

  for (const prompt of positionals) {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), coachTurnTimeoutMs)
    const started = Date.now()
    try {
      const result = await runCoachV2Turn({
        message: prompt,
        state,
        history,
        brain: createLocalCoachBrain({
          getSession: async () => bounded.session,
          signal: controller.signal,
          maxOutputTokens: coachMaxOutputTokens,
        }),
        signal: controller.signal,
        isCurrentProfile: () => true,
      })
      const elapsedMs = Date.now() - started
      console.log(JSON.stringify({ prompt, elapsedMs, result }))
      if (result.kind === 'response') {
        state = result.state
        const coachText =
          result.response.kind === 'answer'
            ? result.response.blocks.flatMap((b) => (b.kind === 'text' ? [b.text] : [])).join(' ')
            : result.response.kind === 'clarification'
              ? result.response.question
              : result.response.kind === 'cannot_fulfill'
                ? result.response.reason
                : result.response.kind === 'workout_draft' || result.response.kind === 'routine_draft'
                  ? result.response.coachMessage ?? 'Draft created'
                  : 'Updated'
        history.push({ role: 'user', text: prompt }, { role: 'coach', text: coachText })
      }
    } finally {
      clearTimeout(timer)
    }
  }
  await bounded.session.dispose()
}

void main()
