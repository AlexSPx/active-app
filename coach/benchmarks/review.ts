import { randomInt, randomUUID } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { z } from 'zod'
import { gradeProgram } from './grade'
import { dimensions, mean, weighted, type Dimension } from './quality'
import { compatible, json, read, type ProgramRow } from './report'

function display(r: ProgramRow) {
  const grade = gradeProgram(r.program, r.trace)
  return {
    reply: r.trace.text,
    workouts:
      grade.metrics?.sessions.map((s) =>
        s.items.map(({ name, sets, reps, rest }) => ({ name, sets, reps, rest }))
      ) ?? [],
  }
}
function prepare(first: string, second: string, prefix: string) {
  const a = read(first),
    b = read(second)
  compatible(a, b)
  const key: Record<string, { profile: string; seed: number; candidate: 'A' | 'B' }> = {}
  const rows = a.plans.map((row) => {
    const other = b.plans.find((x) => x.program.id === row.program.id && x.seed === row.seed)!
    const id = randomUUID(),
      flip = randomInt(2)
    key[id] = { profile: row.program.id, seed: row.seed, candidate: flip ? 'A' : 'B' }
    const scores = Object.fromEntries(dimensions.map((k) => [k, null]))
    return {
      id,
      prompt: row.program.prompt,
      schedule: row.program.schedule,
      A: display(flip ? other : row),
      B: display(flip ? row : other),
      scoresA: scores,
      scoresB: scores,
      winner: null,
      evidence: '',
      unsafeA: null,
      unsafeB: null,
    }
  })
  writeFileSync(prefix + '.key.json', json(key), { flag: 'wx', mode: 0o600 })
  writeFileSync(prefix + '.review.json', json(rows), { flag: 'wx' })
}
const scores = z.strictObject(
  Object.fromEntries(dimensions.map((k) => [k, z.number().int().min(0).max(4)]))
)
const answer = z.object({
  id: z.string(),
  scoresA: scores,
  scoresB: scores,
  winner: z.enum(['A', 'B', 'tie']),
  evidence: z.string().trim().min(1),
  unsafeA: z.boolean(),
  unsafeB: z.boolean(),
})
function tally(file: string, keyFile: string) {
  const key = JSON.parse(readFileSync(keyFile, 'utf8'))
  const rows = z
    .array(answer)
    .nonempty()
    .parse(JSON.parse(readFileSync(file, 'utf8')))
  if (
    new Set(rows.map((r) => r.id)).size !== rows.length ||
    rows.length !== Object.keys(key).length
  )
    throw Error('Missing or duplicate reviews')
  const result = rows.map((r) => {
    const { profile, seed, candidate } = key[r.id]
    const a = weighted(r.scoresA as Record<Dimension, number>) / 4,
      b = weighted(r.scoresB as Record<Dimension, number>) / 4
    return {
      profile,
      seed,
      baseline: candidate === 'A' ? b : a,
      candidate: candidate === 'A' ? a : b,
      unsafe: candidate === 'A' ? r.unsafeA : r.unsafeB,
      outcome: r.winner === 'tie' ? 'tie' : r.winner === candidate ? 'win' : 'loss',
      evidence: r.evidence,
    }
  })
  console.log(
    json({
      candidate: mean(result.map((r) => r.candidate)),
      baseline: mean(result.map((r) => r.baseline)),
      safetyPassed: result.every((r) => !r.unsafe),
      winPct: 100 * mean(result.map((r) => Number(r.outcome === 'win'))),
      ties: result.filter((r) => r.outcome === 'tie').length,
      result,
    })
  )
}
const [mode, a, b, prefix] = process.argv.slice(2)
if (mode === 'prepare' && prefix) prepare(a, b, prefix)
else if (mode === 'tally' && a && b) tally(a, b)
else
  throw Error(
    'Expected prepare baseline.jsonl candidate.jsonl prefix OR tally review.json key.json'
  )
