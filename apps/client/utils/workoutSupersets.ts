import type { WorkoutExercise } from '../types/workout'

type SupersetMember = { supersetWithNext?: boolean }

export function workoutExerciseGroups<T extends SupersetMember>(
  exercises: readonly T[]
): Array<[T] | [T, T]> {
  const groups: Array<[T] | [T, T]> = []
  for (let index = 0; index < exercises.length; index += 1) {
    const exercise = exercises[index]
    const next = exercises[index + 1]
    if (exercise.supersetWithNext && next) {
      groups.push([exercise, next])
      index += 1
    } else {
      groups.push([exercise])
    }
  }
  return groups
}

export function removeWorkoutExercise(exercises: WorkoutExercise[], id: string): WorkoutExercise[] {
  return workoutExerciseGroups(exercises).flatMap(([first, second]) => {
    if (first.id === id) return second ? [second] : []
    if (second?.id === id) return [{ ...first, supersetWithNext: undefined }]
    return second ? [first, second] : [first]
  })
}
