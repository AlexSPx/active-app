import {
  recordWorkoutPickerReturn,
  startWorkoutPickerReturn,
  takeWorkoutPickerReturn,
} from '../../features/routines/workoutPickerReturn'

test('only the originating draft can consume a newly saved workout once', () => {
  const first = startWorkoutPickerReturn()
  const second = startWorkoutPickerReturn()
  recordWorkoutPickerReturn(first, 'new-workout')
  recordWorkoutPickerReturn('unregistered', 'unrelated-workout')
  expect(takeWorkoutPickerReturn(second)).toBeNull()
  expect(takeWorkoutPickerReturn(first)).toBe('new-workout')
  expect(takeWorkoutPickerReturn(first)).toBeNull()
  expect(takeWorkoutPickerReturn('unregistered')).toBeNull()
})
