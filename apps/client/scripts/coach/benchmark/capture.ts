import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { parseArgs } from 'node:util'
import { z } from 'zod'
import { activeCoachModel } from '../../../features/coach/runtime/modelManifest'
import { fingerprint } from './report'
import { coachTurnTimeoutMs } from '../../../features/coach/session'
import { initial, pairs, profiles } from './cases'
import { turn, type Trace } from './runTurn'
const { values } = parseArgs({
  options: {
    model: { type: 'string' },
    port: { type: 'string', default: '18081' },
    split: { type: 'string', default: 'pilot' },
    seeds: { type: 'string', default: '42' },
    build: { type: 'string' },
  },
})
const split = z.enum(['pilot', 'dev', 'test']).parse(values.split)
const port = z.coerce.number().int().min(1).max(65535).parse(values.port)
const seeds = values.model
  ? values.seeds.split(',').map((s) => z.coerce.number().int().min(0).max(4294967294).parse(s))
  : [0]
if (new Set(seeds).size !== seeds.length) throw Error('Duplicate seeds')
function emit(row: unknown) {
  console.log(JSON.stringify(row))
}
async function capture() {
  let sha256
  if (values.model) {
    const hash = createHash('sha256')
    for await (const chunk of createReadStream(values.model)) hash.update(chunk)
    sha256 = hash.digest('hex')
    const health = await fetch('http://127.0.0.1:' + port + '/health', {
      signal: AbortSignal.timeout(5000),
    })
    if (!health.ok) throw Error('llama-server unavailable')
  }
  const suite = pairs(split)
  const programs = profiles(split)
  emit({
    kind: 'run',
    split,
    seeds,
    fingerprint: fingerprint(split),
    commit: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
    settings: activeCoachModel.settings,
    coachTurnTimeoutMs,
    sha256,
    build: values.build,
    mode: values.model ? 'model' : 'solver',
    active: sha256 === activeCoachModel.sha256,
  })
  for (const seed of seeds) {
    const server = values.model ? { seed, port } : undefined
    for (const p of programs) {
      const trace = await turn(initial(p), p.prompt, p.expected, server)
      emit({ kind: 'program', seed, program: p, trace })
    }
    for (const branch of suite) {
      let frozen = initial()
      if (branch.start) {
        const fixture = await turn(frozen, branch.setup ?? '', branch.start)
        if (fixture.result.kind !== 'response' || !fixture.result.state.draft)
          throw Error('Invalid fixture ' + branch.id)
        frozen = fixture.result.state
      }
      let setup: Trace | undefined
      let trace: Trace | undefined
      if (branch.setup) {
        setup = await turn(initial(), branch.setup, branch.start!, server)
        if (setup.result.kind === 'response' && setup.result.state.draft) {
          trace = await turn(setup.result.state, branch.prompt, branch.expected, server, [
            { role: 'user', text: branch.setup },
            { role: 'coach', text: setup.text },
          ])
        }
      } else trace = await turn(frozen, branch.prompt, branch.expected, server, [], branch.sessions)
      const replay = branch.setup
        ? await turn(frozen, branch.prompt, branch.expected, server, [
            { role: 'user', text: branch.setup },
            { role: 'coach', text: frozen.draft?.coachMessage ?? '' },
          ])
        : undefined
      emit({ kind: 'branch', seed, branch, frozen, setup, trace, replay })
    }
  }
  emit({ kind: 'complete', rows: seeds.length * (programs.length + suite.length) })
}
capture().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
