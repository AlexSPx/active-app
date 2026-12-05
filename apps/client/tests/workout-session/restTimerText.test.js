const {
  getRestTimerNextStepText,
  getSessionSetsInOrder,
  shouldStartRestAfterSet,
} = require('../../features/workout-session/utils')

const exercise = (name, category, sets) => ({
  name,
  category,
  sets: sets.map((id, index) => ({ id, completed: index === 0 })),
})

it('names the next incomplete strength set', () => {
  const exercises = [exercise('Squat', 'STRENGTH', ['squat-1', 'squat-2'])]

  expect(getRestTimerNextStepText(exercises, 'squat-1')).toBe('Next up: Squat, set 2.')
})

it('names the next cardio interval in the following exercise', () => {
  const exercises = [
    exercise('Squat', 'STRENGTH', ['squat-1']),
    exercise('Run', 'CARDIO', ['run-1', 'run-2']),
  ]

  expect(getRestTimerNextStepText(exercises, 'squat-1')).toBe('Next up: Run, interval 2.')
})

it('does not promise another set when the completed set is the last one', () => {
  const exercises = [exercise('Squat', 'STRENGTH', ['squat-1'])]

  expect(getRestTimerNextStepText(exercises, 'squat-1')).toBe(
    'All sets are complete. Finish your workout whenever you are ready.'
  )
})

it('alternates a strength and timed superset and rests only when the round is finished', () => {
  const squat = {
    ...exercise('Squat', 'STRENGTH', ['squat-1', 'squat-2', 'squat-3']),
    supersetWithNext: true,
  }
  const run = exercise('Run', 'CARDIO', ['run-1', 'run-2'])
  const exercises = [squat, run]
  squat.sets[0].completed = false
  run.sets[0].completed = false

  expect(getSessionSetsInOrder(exercises).map(({ set }) => set.id)).toEqual([
    'squat-1',
    'run-1',
    'squat-2',
    'run-2',
    'squat-3',
  ])
  expect(shouldStartRestAfterSet(exercises, 'squat-1')).toBe(false)
  expect(shouldStartRestAfterSet(exercises, 'run-1')).toBe(false)
  squat.sets[0].completed = true
  expect(shouldStartRestAfterSet(exercises, 'run-1')).toBe(true)
  run.sets[0].completed = true
  expect(getRestTimerNextStepText(exercises, 'run-1')).toBe('Next up: Squat, set 2.')
  expect(shouldStartRestAfterSet(exercises, 'squat-3')).toBe(true)
  expect(shouldStartRestAfterSet([run], 'run-2')).toBe(false)
})
