import type { WorkoutDraftSetType, WorkoutExercise, WorkoutSet } from '../../types/workout'

export function moveWorkoutExercise(
  exercises: WorkoutExercise[],
  index: number,
  direction: -1 | 1
): WorkoutExercise[] {
  const target = index + direction
  if (index < 0 || index >= exercises.length || target < 0 || target >= exercises.length)
    return exercises
  const moved = [...exercises]
  ;[moved[index], moved[target]] = [moved[target], moved[index]]
  return moved
}

export function appendDraftSet(exercise: WorkoutExercise, setType?: WorkoutDraftSetType) {
  const timed =
    exercise.category === 'CARDIO' || exercise.coachPrescription?.sets[0]?.kind === 'timed'
  const set: WorkoutSet = timed
    ? { reps: null, weight: null, durationSeconds: 0 }
    : {
        reps: null,
        weight: null,
        ...(setType === 'warmup' ? { setType } : {}),
        ...(setType === 'amrap' ? { amrap: true } : {}),
        ...(setType === 'drop-set' ? { dropEfforts: [{ weight: null, reps: null }] } : {}),
      }
  const firstWorking =
    set.setType === 'warmup'
      ? exercise.sets.findIndex((previous) => previous.setType !== 'warmup')
      : -1
  return firstWorking < 0
    ? [...exercise.sets, set]
    : [...exercise.sets.slice(0, firstWorking), set, ...exercise.sets.slice(firstWorking)]
}
