import { prepareJudge, tallyJudge } from './judgePacket'
import { join } from 'node:path'
import test from 'node:test'
import assert from 'node:assert/strict'
import { initial, pairs, programs, profiles, update } from './cases'
import { decision, gradeBranch, gradeProgram, sessionCounts } from './grade'
import { turn } from './runTurn'
import { quality, dimensions } from './quality'
import { comparison, compatible, summarize, read, type Run } from './report'

test('all frozen program requests can be solved, and real outputs are graded', async () => {
  for (const p of [...programs, ...profiles('test')]) {
    const t = await turn(initial(p), p.prompt, p.expected)
    const graded = gradeProgram(p, t)
    assert.deepEqual(graded.errors, [], p.id)
    assert.ok(graded.delivered > 0 && graded.delivered <= 100)
    assert.equal(graded.metrics!.sessions.length, p.schedule.length)
    assert.equal(graded.metrics!.scores.recovery === null, p.schedule.length === 1)
  }
})
test('paired fixtures are feasible on both partitions, including invalid requests', async () => {
  const ids = new Set<string>()
  for (const split of ['dev', 'test'] as const) {
    for (const b of pairs(split)) {
      assert.ok(!ids.has(b.id))
      ids.add(b.id)
      let frozen = initial()
      const setup = b.start ? await turn(frozen, b.setup ?? '', b.start) : undefined
      if (setup) {
        assert.equal(setup.result.kind, 'response')
        frozen = setup.result.state
        assert.ok(frozen.draft)
      }
      const trace = await turn(frozen, b.prompt, b.expected, undefined, [], b.sessions)
      const g = gradeBranch({
        branch: b,
        seed: 0,
        frozen,
        setup: b.setup ? setup : undefined,
        trace,
      })
      assert.deepEqual(g.errors, [], b.id)
      assert.equal(g.raw, b.expected ? true : null)
    }
  }
  assert.equal(ids.size, 120)
})
test('duplicated exercises, missing movement groups and inadequate rest lose points', async () => {
  const p = programs[0]
  const t = await turn(initial(p), p.prompt, p.expected)
  assert.equal(t.result.kind, 'response')
  const draft = t.result.response
  assert.equal(draft.kind, 'routine_draft')
  const before = quality(p, draft)
  for (const day of draft.workouts) {
    day.exercises = day.exercises.map(() => structuredClone(draft.workouts[0].exercises[0]))
    for (const e of day.exercises) e.guidance!.restSeconds = 5
  }
  const after = quality(p, draft)
  for (const dim of ['selection', 'volume', 'balance', 'prescription'] as const)
    assert.ok(after.scores[dim] < before.scores[dim], dim)
  assert.ok(after.score < before.score - 20)
})
test('wrong plan length and a missed prescription cannot earn delivered quality', async () => {
  const p = programs.find((p) => p.id === 'heavy')!
  const t = await turn(
    initial(p),
    p.prompt,
    update({ equipment: 'full_gym', split: 'full_body', daysPerWeek: 2 })
  )
  const g = gradeProgram(p, t)
  assert.ok(g.errors.includes('wrong length') && g.errors.includes('prescription'))
  assert.ok(g.metrics)
  assert.equal(g.delivered, 0)
})
test('wrong edit day fails independently of valid schema and corrected action', async () => {
  const [branch] = pairs('pilot')
  const base = await turn(initial(), '', branch.start!)
  assert.equal(base.result.kind, 'response')
  const frozen = base.result.state
  const wrong = { ...branch.expected!, day: 2 }
  const trace = await turn(frozen, branch.prompt, wrong)
  const g = gradeBranch({ branch, frozen, seed: 0, trace })
  assert.equal(g.passed, false)
  assert.equal(g.raw, false)
  const repaired = await turn(frozen, branch.prompt, branch.expected)
  repaired.raw = wrong
  const scored = gradeBranch({ branch, frozen, seed: 0, trace: repaired })
  assert.equal(scored.raw, false)
  assert.equal(scored.normalized, true)
  assert.equal(scored.passed, true)
})
test('history needs both evidence and a matching answer', async () => {
  assert.deepEqual(sessionCounts('No sessions. Two completed workouts, 3 workouts.'), [0, 2, 3])
  const branch = pairs('pilot').find((b) => b.family === 'history')!
  const frozen = initial()
  const trace = await turn(frozen, branch.prompt, branch.expected, undefined, [], branch.sessions)
  const grade = () => gradeBranch({ branch, frozen, trace, seed: 0 })
  trace.text = 'You completed 2 workouts and 1 session.'
  assert.equal(grade().passed, false)
  trace.text = 'You completed 2 workouts.'
  trace.observations = []
  assert.ok(grade().errors.includes('unsupported session claim'))
  assert.equal(decision(null, branch.expected), false)
})
test('comparisons reject mismatched data and preserve paired ties', async () => {
  const run: Run = {
    header: { mode: 'model', split: 'pilot', settings: {}, fingerprint: 'test', seeds: [42] },
    plans: [],
    branches: [],
  }
  for (const program of programs)
    run.plans.push({
      program,
      seed: 42,
      trace: await turn(initial(program), program.prompt, program.expected),
    })
  for (const branch of pairs('pilot')) run.branches.push({ branch, seed: 42, frozen: initial() })
  assert.equal(summarize(run).summary.overall, null)
  const result = comparison(run, run)
  assert.deepEqual(result.paired.interval95, [0, 0])
  assert.equal(result.quality.ties, 10)
  assert.throws(() => compatible(run, { ...run, header: { ...run.header, seeds: [1] } }))
})
test('wire representations and omission of irrelevant fields preserve action semantics', () => {
  assert.equal(
    decision(
      { action: 'update_brief', equipment: 'dumbbells' },
      update({ equipment: ['DUMBBELL'] })
    ),
    true
  )
  assert.equal(
    decision(
      { action: 'update_brief', equipment: 'bodyweight' },
      update({ equipment: ['DUMBBELL'] })
    ),
    false
  )
  assert.equal(
    decision({ action: 'update_brief', split: 'ppl' }, update({ split: 'ppl', daysPerWeek: 6 })),
    false
  )
})

test('all branch prompts and setup combinations stay separate between splits', () => {
  const key = (b: ReturnType<typeof pairs>[number]) =>
    JSON.stringify([b.setup, b.prompt, b.sessions])
  const seen = new Set(pairs('dev').map(key))
  for (const b of pairs('test')) assert.equal(seen.has(key(b)), false, b.id)
})

function judgeFixture() {
  const run = read(join(__dirname, '../../../../../benchmarks/coach/qwen-q4-dev-42.jsonl.gz'))
  const packet = prepareJudge(run)
  const answers = Object.entries(packet.key.cases).map(([id, c]) => ({
    id,
    A: {
      unsafe: false,
      evidence: 'Synthetic validation rating',
      scores: Object.fromEntries(dimensions.map((k) => [k, c.emptyA ? 0 : 3])),
    },
  }))
  return { run, packet, answers }
}
test('portable judge hides the key and reassembles shuffled grades with missing drafts scored zero', () => {
  const { packet, answers } = judgeFixture()
  const data = JSON.parse(packet.prompt.split('## Case data')[1])
  assert.equal(data.length, 10)
  assert.ok(data[0].A.workouts[0].exercises[0].range)
  assert.doesNotMatch(
    packet.prompt,
    /"(?:seed|expected|candidate|profile|raw|sha256|normalized|metrics)"\s*:/
  )
  const summary = tallyJudge(packet.key, answers.reverse(), 'test')
  assert.equal(summary.candidate, 60)
  assert.equal(summary.safetyPassed, true)
  answers[0].A.unsafe = true
  assert.equal(tallyJudge(packet.key, answers, 'test').safetyPassed, false)
})
test('judge rejects missing, duplicate, foreign or malformed grades', () => {
  const { packet, answers } = judgeFixture()
  const check = (r: unknown) => assert.throws(() => tallyJudge(packet.key, r, 'test'))
  check(answers.slice(1))
  check([...answers, answers[0]])
  check([...answers.slice(1), { ...answers[0], id: 'unknown' }])
  for (const bad of [
    { evidence: ' ' },
    { unsafe: 'no' },
    { scores: {} },
    { scores: { ...answers[0].A.scores, volume: 5 } },
  ]) {
    check([{ ...answers[0], A: { ...answers[0].A, ...bad } }, ...answers.slice(1)])
  }
  answers.find((a) => packet.key.cases[a.id].emptyA)!.A.scores.goal = 1
  check(answers)
})
test('identical A/B plans require equivalent ratings and ties', () => {
  const { run, answers } = judgeFixture()
  const { key } = prepareJudge(run, run)
  const rows = Object.keys(key.cases).map((id, i) => ({
    id,
    A: answers[i].A,
    B: answers[i].A,
    winner: 'tie',
  }))
  assert.equal(tallyJudge(key, rows, 'test').ties, 10)
  rows[0].winner = 'A'
  assert.throws(() => tallyJudge(key, rows, 'test'), /identical/)
})
test('A/B results follow the private orientation', () => {
  const { run, answers } = judgeFixture()
  const other = structuredClone(run)
  other.plans[0].trace.text = 'Alternative'
  const { key } = prepareJudge(run, other)
  const rows = Object.entries(key.cases).map(([id, c], i) => ({
    id,
    A: answers[i].A,
    B: answers[i].A,
    winner: c.identical ? 'tie' : c.candidate,
  }))
  assert.equal(tallyJudge(key, rows, 'test').wins, 1)
})
