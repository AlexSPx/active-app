const {
  previousByExercise,
  previousWorkingIndex,
} = require('../../features/workout-session/previous')
const { displayLoad, canonicalLoad } = require('../../utils/load')

const press = {
  exerciseId: 'press',
  occurrence: 0,
  weight: [20, 60, 55],
  reps: [10, 8, 7],
  warmupSetIndices: [0],
}
const now = '2026-12-10T12:00:00Z'
const record = (exerciseRecords, day = '09') => ({
  createdAt: `2026-12-${day}T08:00:00Z`,
  exerciseRecords,
})

test('warm-up before working sets keeps the original index for staged sets', () => {
  const ex = previousByExercise([record([press])], now)
    .get('press')
    .get(0)
  expect(ex.weight[previousWorkingIndex(ex, 1)]).toBe(60)
  expect(previousWorkingIndex(ex, 2)).toBe(2)
  expect(previousWorkingIndex(ex, 3)).toBe(-1)
  expect(previousWorkingIndex(ex, null)).toBe(-1)
})

test('skipped exercise occurrences never shift or backfill from older workouts', () => {
  const latest = { ...press, occurrence: 1, weight: [10, 25, 30] }
  const prior = previousByExercise(
    [record([press], '08'), record([press], '11'), record([latest])],
    now
  )
  expect(prior.get('press').get(0)).toBeUndefined()
  expect(prior.get('press').get(1)).toEqual(latest)
})

test('legacy, malformed, or repeated keys do not guess working sets', () => {
  for (const original of [
    { ...press, warmupSetIndices: undefined },
    { ...press, warmupSetIndices: [4] },
    { ...press, reps: [8] },
  ]) {
    expect(previousWorkingIndex(original, 1)).toBe(-1)
  }
  expect(
    previousByExercise([record([{ ...press, occurrence: undefined }])], now).get('press').size
  ).toBe(0)
  expect(previousByExercise([record([press, press])], now).get('press').size).toBe(0)
  expect(previousByExercise([record([press])], null).size).toBe(0)
})

test('loads stay in kilograms until the user edits them', () => {
  expect(displayLoad(50, 'lb')).toBe(110.23)
  expect(canonicalLoad(100, 'lb')).toBeCloseTo(45.359237, 7)
  expect(canonicalLoad(null, 'lb')).toBeNull()
  expect(displayLoad(0, 'lb')).toBe(0)
})
