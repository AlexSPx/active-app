import type { WorkoutRecordExercise } from '../../types/api'

type RecordedExercise = Pick<WorkoutRecordExercise, 'exerciseId' | 'supersetWithNext'>

export function preserveRecordSupersets(
  incoming: WorkoutRecordExercise[],
  saved: readonly RecordedExercise[]
): WorkoutRecordExercise[] {
  if (
    !saved.some((exercise) => exercise.supersetWithNext) ||
    incoming.length !== saved.length ||
    !incoming.every(
      (exercise, index) => exercise.exerciseId && exercise.exerciseId === saved[index].exerciseId
    )
  ) {
    return incoming
  }

  return incoming.map((exercise, index) =>
    saved[index].supersetWithNext && exercise.supersetWithNext === undefined
      ? { ...exercise, supersetWithNext: true }
      : exercise
  )
}
