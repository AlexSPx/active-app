const { postWorkoutAnalysis } = require('../../../../coach/src/postWorkoutAnalysis')

const bench = {
  exerciseId: 'bench',
  exerciseName: 'Bench press',
  occurrence: 0,
  warmupSetIndices: [0],
  weight: [20, 60, 60],
  reps: [10, 8, 8],
}
const row = { ...bench, exerciseId: 'row', exerciseName: 'Row' }
const run = {
  exerciseId: 'run',
  exerciseName: 'Run',
  occurrence: 0,
  durationSeconds: [60, 30],
  weight: [],
  reps: [],
}
const session = (exerciseRecords, day = '10') => ({
  id: 'record-' + day,
  workoutId: 'upper',
  createdAt: `2026-10-${day}T08:30:00Z`,
  startTime: `2026-10-${day}T08:00:00Z`,
  exerciseRecords,
})
const analyze = (now, before, unit = 'kg') =>
  postWorkoutAnalysis(session(now), [session(before, '03')], unit)

test('prioritizes a gain and a focus over neutral results, excluding warm-ups', () => {
  const prior = [run, { ...row, reps: [3, 10, 9] }, { ...bench, reps: [50, 7, 7] }]
  const current = [run, row, bench]
  const original = JSON.stringify({ prior, current })
  const results = analyze(current, prior)
  expect(results.map((item) => item.name)).toEqual(['Bench press', 'Row'])
  expect(results[0].text).toContain('16 reps across 2 working sets at 60 kg, up from 14')
  expect(results[1].text).toContain('down from 19')
  expect(results[1].text).toContain('rest or effort')
  expect(JSON.stringify({ prior, current })).toBe(original)
})

test('uses the latest prior appearance within this workout only', () => {
  const now = session([bench])
  const prior = session([{ ...bench, reps: [1, 6, 6] }], '04')
  const history = [
    { ...session([bench], '08'), workoutId: 'other' },
    { ...session([bench], '09'), id: now.id },
    { ...session([bench], '09'), createdAt: now.startTime },
    session([bench], '02'),
    now,
    session([bench], '12'),
    session([row], '06'),
    prior,
  ]
  expect(postWorkoutAnalysis(now, history, 'kg')[0].text).toContain('up from 12')
})

test('shows a baseline on a first workout and never backfills an incompatible recent log', () => {
  const now = session([bench])
  const older = session([bench], '01')
  const baseline = postWorkoutAnalysis(now, [], 'kg')
  expect(baseline[0].text).toContain(
    '16 reps across 2 working sets at 60 kg. Use this as a baseline'
  )
  for (const candidate of [
    { ...bench, warmupSetIndices: undefined },
    { ...bench, occurrence: 1 },
    { ...bench, reps: [10, 10], weight: [20, 60] },
    { ...bench, reps: [10, 8, 9], weight: [20, 55, 55] },
    { ...run, exerciseId: 'bench' },
  ]) {
    expect(postWorkoutAnalysis(now, [older, session([candidate], '03')], 'kg')).toEqual(baseline)
  }
})

test('compares changed load only at matching reps and renders the selected units', () => {
  const result = analyze([bench], [{ ...bench, weight: [20, 55, 55] }], 'lb')
  expect(result[0].text).toContain('132.28 lb, compared with 121.25 lb')
  expect(analyze([bench], [bench])[0].text).toContain('matched your previous total')
})

test('compares time across equal interval counts without implying faster pace', () => {
  expect(analyze([run], [{ ...run, durationSeconds: [40, 35] }])[0].text).toContain(
    '1:30 across 2 intervals, compared with 1:15'
  )
  expect(analyze([run], [{ ...run, durationSeconds: [45] }])[0].text).toContain('baseline')
})

test('omits unsupported, ambiguous and malformed performances', () => {
  expect(analyze([bench, bench], [bench])).toEqual([])
  for (const change of [
    { exerciseId: undefined },
    { occurrence: undefined },
    { warmupSetIndices: [5] },
    { weight: [20, 0, 0] },
    { weight: [20, 50, 60] },
    { weight: [20, 50] },
    { reps: [5, 0, 10] },
    { durationSeconds: [30] },
    { durationSeconds: '30' },
    { stagedSets: [{}] },
    { amrapSetIndices: [2] },
  ]) {
    expect(analyze([{ ...bench, ...change }], [bench])).toEqual([])
  }
})
