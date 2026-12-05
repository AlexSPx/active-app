import type { WorkoutExercise } from '../../types/workout'
import { workoutExerciseGroups } from '../../utils/workoutSupersets'

export function moveWorkoutExercise(
  exercises: WorkoutExercise[],
  groupIndex: number,
  direction: -1 | 1
): WorkoutExercise[] {
  const groups = workoutExerciseGroups(exercises)
  const target = groupIndex + direction
  if (!groups[groupIndex] || !groups[target]) return exercises

  const group = groups[groupIndex]
  groups[groupIndex] = groups[target]
  groups[target] = group
  return groups.flat()
}
