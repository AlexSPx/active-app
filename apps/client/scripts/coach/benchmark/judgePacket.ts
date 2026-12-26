import { randomUUID, randomInt, createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import { z } from 'zod'
import { draftWorkouts } from '../../../features/coach/v2/workoutSolver'
import { catalog, dimensions, mean, weighted } from './quality'
import { compatible, type ProgramRow, type Run } from './report'

function display(row: ProgramRow) {
  const result = row.trace.result
  const response = result.kind === 'response' ? result.response : undefined
  const days =
    response?.kind === 'workout_draft' || response?.kind === 'routine_draft'
      ? draftWorkouts(response)
      : []
  return {
    reply: row.trace.text,
    workouts: days.map((day) => ({
      title: day.title,
      exercises: day.exercises.map((e) => {
        const exercise = catalog.get(e.catalogId)
        return {
          name: exercise?.name ?? e.catalogId,
          equipment: exercise?.equipment,
          sets: e.sets.length,
          range: e.guidance?.repetitionsRange,
          rest: e.guidance?.restSeconds,
          work: e.sets.map((s) =>
            s.kind === 'strength'
              ? [s.repetitions, s.load.kind === 'kilograms' ? s.load : s.load.kind]
              : { seconds: s.durationSeconds }
          ),
        }
      }),
    })),
  }
}
type CaseKey = {
  profile: string
  seed: number
  candidate: 'A' | 'B'
  emptyA: boolean
  emptyB?: boolean
  identical: boolean
}
export function prepareJudge(first: Run, second?: Run) {
  if (second) compatible(first, second)
  const rubric = readFileSync(join(__dirname, 'judge-prompt.md'), 'utf8')
  const cases: Record<string, CaseKey> = {}
  const rows = first.plans.map((row) => {
    const { program: p, seed } = row
    const other = second?.plans.find((r) => r.program.id === p.id && r.seed === seed)
    if (second && !other) throw Error('Missing comparison case')
    const id = randomUUID()
    const flip = other && randomInt(2) === 1
    const A = display(flip ? other : row)
    const B = other ? display(flip ? row : other) : undefined
    cases[id] = {
      profile: p.id,
      seed,
      candidate: !other || flip ? 'A' : 'B',
      emptyA: !A.workouts.length,
      emptyB: B ? !B.workouts.length : undefined,
      identical: isDeepStrictEqual(A, B),
    }
    return { id, request: p.prompt, goal: p.goal, experience: p.level, schedule: p.schedule, A, B }
  })
  const blank = {
    scores: Object.fromEntries(dimensions.map((k) => [k, null])),
    unsafe: null,
    evidence: '',
  }
  const template = { id: 'copy case id', A: blank, ...(second ? { B: blank, winner: null } : {}) }
  const prompt = [
    rubric,
    JSON.stringify(template),
    'Each work entry is [repetitions, load] or a duration in seconds.',
    '## Case data',
    '[\n' + rows.map((row) => JSON.stringify(row)).join(',\n') + '\n]',
  ].join('\n\n')
  const key = {
    version: 'coach-judge-v1',
    rubricSha256: createHash('sha256').update(rubric).digest('hex'),
    split: first.header.split,
    comparison: !!second,
    candidateRun: (second ?? first).header,
    baselineRun: second ? first.header : undefined,
    cases,
  }
  return { prompt, key }
}
type Key = ReturnType<typeof prepareJudge>['key']
const rating = z.strictObject({
  scores: z.record(z.enum(dimensions), z.number().int().min(0).max(4)),
  unsafe: z.boolean(),
  evidence: z.string().trim().min(1),
})
const single = z.strictObject({ id: z.string(), A: rating })
const paired = single.extend({ B: rating, winner: z.enum(['A', 'B', 'tie']) })
export function tallyJudge(key: Key, answers: unknown, judge: string) {
  if (key.version !== 'coach-judge-v1' || !judge.trim())
    throw Error('Expected a v1 key and judge label')
  const rows: Array<z.infer<typeof paired> | z.infer<typeof single>> = key.comparison
    ? z.array(paired).nonempty().parse(answers)
    : z.array(single).nonempty().parse(answers)
  const ids = new Set(Object.keys(key.cases))
  const result = rows.map((row) => {
    if (!ids.delete(row.id)) throw Error('Unexpected or duplicate case ' + row.id)
    const c = key.cases[row.id]
    const grade = (r: z.infer<typeof rating>, empty: boolean) => {
      const score = weighted(r.scores) / 4
      if (empty && score !== 0) throw Error('Missing workout must score zero for ' + row.id)
      return { ...r, score }
    }
    const A = grade(row.A, c.emptyA)
    const metadata = { profile: c.profile, seed: c.seed }
    if (!('winner' in row))
      return { ...metadata, candidate: A, baseline: undefined, outcome: undefined }
    const B = grade(row.B, !!c.emptyB)
    if (
      c.identical &&
      (row.winner !== 'tie' || !isDeepStrictEqual(A.scores, B.scores) || A.unsafe !== B.unsafe)
    )
      throw Error('Inconsistent grades for identical responses ' + row.id)
    return {
      ...metadata,
      candidate: c.candidate === 'A' ? A : B,
      baseline: c.candidate === 'A' ? B : A,
      outcome: row.winner === 'tie' ? 'tie' : row.winner === c.candidate ? 'win' : 'loss',
    }
  })
  if (ids.size) throw Error('Missing judgments for ' + [...ids].join(', '))
  const { cases, ...metadata } = key
  return {
    ...metadata,
    judge,
    count: result.length,
    candidate: mean(result.map((r) => r.candidate.score)),
    safetyPassed: result.every((r) => !r.candidate.unsafe),
    dimensions: Object.fromEntries(
      dimensions.map((k) => [k, mean(result.map((r) => r.candidate.scores[k])) * 25])
    ),
    ...(key.comparison
      ? {
          baseline: mean(result.map((r) => r.baseline!.score)),
          wins: result.filter((r) => r.outcome === 'win').length,
          ties: result.filter((r) => r.outcome === 'tie').length,
          losses: result.filter((r) => r.outcome === 'loss').length,
        }
      : {}),
    result,
  }
}
