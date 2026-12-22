import { useCallback } from 'react'
import { useRunningWorkoutStore } from '../../workout-session'
import { useAppNavigation } from '../../../navigation/useAppNavigation'
import type { Set } from '../../../types/workout-session'
import type { ApiWorkout } from '../../../types/api'
import { queryClient } from '../../../lib/queryClient'
import { useProfileQueryKeys } from '../../../lib/hooks/useProfileQueryKeys'

export interface UseWorkoutManagementActions {
  startWorkout: (workout: ApiWorkout) => void
  stopWorkout: (notes?: string) => Promise<void>
  isWorkoutRunning: () => boolean
  runningWorkoutId?: string
  isRecording: boolean
  recordingError: string | null
}

export function useWorkoutManagement(): UseWorkoutManagementActions {
  const runningWorkoutId = useRunningWorkoutStore((state) => state.runningWorkout?.id)
  const isRecording = useRunningWorkoutStore((state) => state.isRecording)
  const recordingError = useRunningWorkoutStore((state) => state.recordingError)
  const isWorkoutRunning = useCallback(() => runningWorkoutId !== undefined, [runningWorkoutId])
  const { navigateToWorkoutSession } = useAppNavigation()
  const ownerKeys = useProfileQueryKeys()

  const startWorkout = (workout: ApiWorkout) => {
    if (
      useRunningWorkoutStore.getState().runningWorkout ||
      !workout.workoutTemplate.exercises.length
    )
      return
    useRunningWorkoutStore.getState().startWorkout({
      id: workout.id,
      name: workout.title || 'Untitled Workout',
      exercises: workout.workoutTemplate.exercises.map((exercise, index) => ({
        coachPrescription: exercise.coachPrescription,
        id: exercise.exerciseId,
        sessionId: `${workout.id}-ex-${index}`,
        name: exercise.exerciseTitle?.trim() || exercise.exerciseId.replace(/_/g, ' '),
        level: 'INTERMEDIATE' as const,
        force: 'PUSH' as const,
        mechanic: 'COMPOUND' as const,
        equipment: exercise.equipment ?? ('OTHER' as const),
        primaryMuscles: exercise.primaryMuscles || [],
        secondaryMuscles: exercise.secondaryMuscles || [],
        instructions: [],
        category: exercise.category,
        sets:
          exercise.category === 'CARDIO' || exercise.coachPrescription?.sets[0]?.kind === 'timed'
            ? (exercise.durationSeconds?.length ?? 0)
            : Math.max(1, exercise.reps.length || 0),
        reps:
          exercise.category === 'CARDIO' || exercise.coachPrescription?.sets[0]?.kind === 'timed'
            ? 0
            : exercise.reps[0] || 10,
        sessionSets: Array.from<unknown, Set>(
          {
            length:
              exercise.category === 'CARDIO' ||
              exercise.coachPrescription?.sets[0]?.kind === 'timed'
                ? (exercise.durationSeconds?.length ?? 0)
                : Math.max(1, exercise.reps.length || 0),
          },
          (_, setIndex) => {
            const dropSet = exercise.dropSets?.find((set) => set.setIndex === setIndex)
            return {
              id: `${workout.id}-ex-${index}-set-${setIndex}`,
              target: exercise.durationSeconds?.[setIndex]
                ? { seconds: exercise.durationSeconds[setIndex] }
                : exercise.weight?.[setIndex] != null && exercise.reps?.[setIndex] != null
                  ? { weight: exercise.weight[setIndex], reps: exercise.reps[setIndex] }
                  : undefined,
              reps:
                dropSet || exercise.coachPrescription?.sets[setIndex]?.kind === 'strength'
                  ? exercise.reps[setIndex]
                  : null,
              weight:
                dropSet || exercise.coachPrescription?.sets[setIndex]?.kind === 'strength'
                  ? exercise.weight[setIndex]
                  : null,
              // initialize durationSeconds for CARDIO so the session UI can render the input
              durationSeconds:
                exercise.category === 'CARDIO' ||
                exercise.coachPrescription?.sets[0]?.kind === 'timed'
                  ? exercise.coachPrescription
                    ? (exercise.durationSeconds?.[setIndex] ?? 0)
                    : 0
                  : undefined,
              ...(exercise.warmupSetIndices?.includes(setIndex)
                ? { setType: 'warmup' as const }
                : {}),
              ...(exercise.amrapSetIndices?.includes(setIndex) ? { amrap: true } : {}),
              ...(dropSet && {
                stagedSet: {
                  technique: 'drop-set',
                  efforts: dropSet.efforts,
                },
              }),
              completed: false,
            }
          }
        ),
      })),
    })

    // Navigate to the workout session
    navigateToWorkoutSession(workout)
  }

  const stopWorkout = async (notes?: string) => {
    await useRunningWorkoutStore.getState().stopWorkout(notes)
    // After a workout is stopped/saved, invalidate dependent queries
    queryClient.invalidateQueries({ queryKey: ownerKeys.workouts.all })
    queryClient.invalidateQueries({ queryKey: ownerKeys.records.all })
  }

  return {
    startWorkout,
    stopWorkout,
    isWorkoutRunning,
    runningWorkoutId,
    isRecording,
    recordingError,
  }
}
