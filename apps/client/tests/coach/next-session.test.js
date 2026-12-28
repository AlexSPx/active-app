const { reviewNextSession } = require('../../../../coach/src/nextSession')

const exercise = {
  exerciseId: 'press',
  exerciseTitle: 'Press',
  category: 'STRENGTH',
  reps: [5, 8, 8, 8],
  weight: [20, 50, 50, 50],
  warmupSetIndices: [0],
  coachPrescription: {
    sets: [5, 8, 8, 8].map((repetitions, i) => ({
      kind: 'strength',
      repetitions,
      load: { kind: 'kilograms', value: i ? 50 : 20 },
    })),
    guidance: { repetitionsRange: { min: 8, max: 10 }, restSeconds: 100 },
  },
}
const logged = {
  exerciseId: 'press',
  occurrence: 0,
  warmupSetIndices: [0],
  weight: [20, 50, 50, 50],
  reps: [5, 10, 9, 8],
  rir: [null, 3, 2, 2],
}
const review = (patch, input, override) =>
  reviewNextSession({ exercises: [{ ...exercise, ...override }] }, [{ ...logged, ...patch }], {
    0: input,
  })[0]

it('adds one rep to the lowest working set, preserving warmups and guidance', () => {
  const change = review()
  expect(change.decision).toBe('add_rep')
  expect(change.updated.reps).toEqual([5, 10, 9, 9])
  expect(change.updated.coachPrescription.sets.map((set) => set.repetitions)).toEqual([5, 10, 9, 9])
  expect(change.updated.coachPrescription.guidance).toEqual(exercise.coachPrescription.guidance)
  expect(exercise.reps).toEqual([5, 8, 8, 8])
  expect(logged.reps).toEqual([5, 10, 9, 8])
})

it('asks for unknown effort and the actual available weight before increasing', () => {
  const top = { reps: [5, 10, 10, 10], rir: [null, null, null, 3] }
  expect(review(top, { nextKg: 52.5 }).decision).toBe('need_effort')
  expect(review(top, { reserve: 2 }).decision).toBe('need_weight')
  expect(review(top, { reserve: 2, nextKg: 50 }).updated).toBeUndefined()
  expect(review(top, { reserve: 2, nextKg: 58 }).decision).toBe('large_jump')
  const change = review(top, { reserve: 2, nextKg: 57.5 })
  expect(change.updated.weight).toEqual([20, 57.5, 57.5, 57.5])
  expect(change.updated.reps).toEqual([5, 8, 8, 8])
  expect(change.updated.coachPrescription.sets.map((set) => set.load.value)).toEqual(
    change.updated.weight
  )
})

it('treats a fixed target as a single number and preserves manual workout metadata', () => {
  const change = review(
    { reps: [5, 8, 8, 8] },
    { nextKg: 52.5 },
    { coachPrescription: undefined, notes: 'pause' }
  )
  expect(change.updated.weight).toEqual([20, 52.5, 52.5, 52.5])
  expect(change.updated.notes).toBe('pause')
  expect(change.updated.coachPrescription).toBeUndefined()
})

it('holds for missed reps and recorded low reserve even with conflicting input', () => {
  expect(review({ reps: [5, 10, 8, 7] }).decision).toBe('below_target')
  const hard = review({ rir: [null, 1, null, 3] }, { reserve: 3, nextKg: 52.5 })
  expect(hard.decision).toBe('too_hard')
  expect(hard.updated).toBeUndefined()
})

it.each([
  { weight: [20, 50, 50, 0] },
  { weight: [20, 55, 55, 55] },
  { weight: [20, 50, 50, 45] },
  { reps: [5, 8] },
  { warmupSetIndices: undefined },
  { occurrence: 1 },
  { amrapSetIndices: [1] },
  { stagedSets: [{}] },
  { durationSeconds: [30] },
  { rir: [null, 3, -1, 2] },
])('skips incomplete, ambiguous or unsupported work sets %j', (patch) => {
  expect(review(patch)).toBeUndefined()
})
it('skips repeated lifts', () => {
  expect(reviewNextSession({ exercises: [exercise, exercise] }, [logged])).toEqual([])
})
