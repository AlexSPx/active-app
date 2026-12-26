import type { RoutineWorkoutDraft } from '../../lib/repositories/RoutineRepository'
import type { RoutinePatternItem, RoutineType } from '../../types/routine'
import type { Exercise, WorkoutExercise } from '../../types/workout'
import { validateWorkoutData } from '../../utils/workoutUtils'

export type InlineDay = RoutineWorkoutDraft | null

export function initialWorkout(number: number, copy?: RoutineWorkoutDraft): RoutineWorkoutDraft {
  return {
    id: 'draft-' + number,
    name: copy ? copy.name.slice(0, 95) + ' copy' : 'Workout ' + number,
    exercises: copy?.exercises ?? [],
  }
}

export function inlinePattern(days: InlineDay[], type: RoutineType): RoutinePatternItem[] {
  return days
    .filter((day) => day || type === 'SEQUENTIAL')
    .map((day, index) => ({
      dayIndex: index + 1,
      dayType: day ? 'WORKOUT' : 'REST',
      workoutId: day?.id ?? null,
    }))
}

export function inlineWorkoutIssue(workouts: RoutineWorkoutDraft[]) {
  for (const workout of workouts) {
    if (!workout.name.trim()) return 'Enter a name for each workout.'
    if (!workout.exercises.length) return 'Add exercises to ' + workout.name + ' to continue.'
    const issue = validateWorkoutData(workout.name, workout.exercises)
    if (issue) return workout.name + ': ' + issue
  }
  return null
}

export function withInitialTarget(exercise: Exercise): WorkoutExercise {
  return {
    ...exercise,
    sets: [
      exercise.category === 'CARDIO'
        ? { weight: null, reps: null, durationSeconds: 60 }
        : { weight: 0, reps: 10 },
    ],
  }
}
