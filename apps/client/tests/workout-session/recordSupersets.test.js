it('retains the recorded superset when refreshing the same exercises from sync', () => {
  const { preserveRecordSupersets } = require('../../lib/data/recordSupersets')
  const squat = { exerciseId: 'squat', exerciseName: 'Squat', reps: [8], weight: [60] }
  const row = { exerciseId: 'row', exerciseName: 'Row', reps: [8], weight: [40] }
  const saved = [{ ...squat, supersetWithNext: true }, row]
  const incoming = [{ ...squat, achievedOneRmValue: 76 }, row]
  expect(preserveRecordSupersets(incoming, saved)).toEqual([
    { ...incoming[0], supersetWithNext: true },
    row,
  ])
  expect(preserveRecordSupersets([row, squat], saved)).toEqual([row, squat])
})
