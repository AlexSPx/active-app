import { useState, useCallback, useMemo } from 'react'
import type { Exercise, Set } from '../../../types/workout-session'
import { useRunningWorkoutStore } from '../stores/runningWorkoutStore'
import { useSettingsStore } from '../../settings'
import type { LocalWorkoutRecordingResult } from '../../../types/api'
import {
  scheduleRestNotification,
  cancelRestNotification,
} from '../../../services/notificationService'
import { queryClient } from '../../../lib/queryClient'
import { useProfileQueryKeys } from '../../../lib/hooks/useProfileQueryKeys'

import { addSessionSet, hasSetValues, type NewSessionSetKind } from '../utils'
import { haptics } from '../../../utils/haptics'

export interface UseWorkoutSessionOptions {
  fallbackExercises?: Exercise[]
}

export interface WorkoutSessionState {
  exercises: Exercise[]
  workoutName: string
  workoutTag: string
  activeTimer: string | null
  restTime: number
  restDeadlineMs: number | null
}

export interface WorkoutSessionActions {
  updateSet: (
    exerciseId: string,
    setId: string,
    values: Partial<
      Pick<Set, 'reps' | 'weight' | 'durationSeconds' | 'setType' | 'rir' | 'stagedSet'>
    >
  ) => void
  toggleSetComplete: (exerciseId: string, setId: string) => void
  addSet: (exerciseId: string, kind?: NewSessionSetKind) => void
  removeSet: (exerciseId: string, setIndex: number) => void
  startRestTimer: (setId: string) => void
  extendRestTimer: () => void
  skipRestTimer: () => void
  finishRestTimer: () => void
  finishWorkout: (notes?: string) => Promise<LocalWorkoutRecordingResult | void>
  cancelWorkout: () => void
}

function vibrateRestDone() {
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const RN: any = (globalThis as any).navigator?.vibrate ? globalThis : null
    if (RN?.navigator?.vibrate) {
      RN.navigator.vibrate(400)
    }
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { Vibration } = require('react-native')
    Vibration.vibrate(400)
  } catch {
    // ignore vibration errors (e.g., web)
  }
}

export function useWorkoutSession(
  options: UseWorkoutSessionOptions = {}
): WorkoutSessionState & WorkoutSessionActions {
  const runningWorkout = useRunningWorkoutStore((state) => state.runningWorkout)
  const stopWorkout = useRunningWorkoutStore((state) => state.stopWorkout)
  const cancelInStore = useRunningWorkoutStore((state) => state.cancelWorkout)

  const [fallbackExercises, setFallbackExercises] = useState<Exercise[]>(
    () => options.fallbackExercises ?? []
  )
  // Active rest timer references a completed set ID while counting down, otherwise null
  const [activeTimer, setActiveTimer] = useState<string | null>(null)
  // Rest timer configuration from settings
  const restTimerEnabled = useSettingsStore((s) => s.restTimerEnabled)
  const defaultRestSeconds = useSettingsStore((s) => s.restTimerDefaultSeconds)
  const ownerKeys = useProfileQueryKeys()
  const [restTime, setRestTime] = useState<number>(defaultRestSeconds)
  const [restDeadlineMs, setRestDeadlineMs] = useState<number | null>(null)

  const workoutName = runningWorkout?.name || 'No Workout'
  const workoutTag = 'In Progress'

  const exercises = useMemo<Exercise[]>(() => {
    if (runningWorkout) {
      return runningWorkout.exercises.map((ex) => ({
        ...ex,
        sets: ex.sessionSets,
      }))
    }
    return fallbackExercises
  }, [fallbackExercises, runningWorkout])

  const updateSet = useCallback<WorkoutSessionActions['updateSet']>(
    (exerciseId, setId, values) => {
      const store = useRunningWorkoutStore.getState()
      if (store.runningWorkout) {
        const currentSet = store.runningWorkout.exercises
          .find((exercise) => exercise.sessionId === exerciseId)
          ?.sessionSets.find((set) => set.id === setId)
        if (!currentSet) return
        const next = { ...currentSet, ...values }
        store.updateExerciseSet(
          exerciseId,
          setId,
          next.reps,
          next.weight,
          next.durationSeconds,
          values.setType,
          values.rir,
          values.stagedSet
        )
        return
      }

      setFallbackExercises((previous) =>
        previous.map((exercise) =>
          exercise.sessionId === exerciseId
            ? {
                ...exercise,
                sets: exercise.sets.map((set) => {
                  if (set.id !== setId) return set
                  const next = { ...set, ...values }
                  return {
                    ...next,
                    completed:
                      set.completed &&
                      hasSetValues(
                        exercise.category,
                        next,
                        exercise.coachPrescription?.sets[0]?.kind === 'timed'
                      ),
                  }
                }),
              }
            : exercise
        )
      )
    },
    []
  )

  const toggleSetComplete = useCallback((exerciseId: string, setId: string) => {
    const store = useRunningWorkoutStore.getState()
    if (store.runningWorkout) {
      store.completeSet(exerciseId, setId)
      return
    }
    setFallbackExercises((prev) =>
      prev.map((exercise) => {
        if (exercise.sessionId !== exerciseId) return exercise
        const targetSet = exercise.sets.find((set) => set.id === setId)
        if (!targetSet) return exercise
        if (
          !targetSet.completed &&
          !hasSetValues(
            exercise.category,
            targetSet,
            exercise.coachPrescription?.sets[0]?.kind === 'timed'
          )
        ) {
          haptics.error()
          return exercise
        }
        return {
          ...exercise,
          sets: exercise.sets.map((set) =>
            set.id === setId ? { ...set, completed: !set.completed } : set
          ),
        }
      })
    )
  }, [])

  const addSet = useCallback<WorkoutSessionActions['addSet']>((exerciseId, kind) => {
    const store = useRunningWorkoutStore.getState()
    if (store.runningWorkout) {
      store.addExerciseSet(exerciseId, kind)
    } else {
      setFallbackExercises((prev) =>
        prev.map((exercise) =>
          exercise.sessionId === exerciseId
            ? {
                ...exercise,
                sets: addSessionSet(exercise.sets, exercise.sessionId, kind),
              }
            : exercise
        )
      )
    }
  }, [])

  const removeSet = useCallback((exerciseId: string, setIndex: number) => {
    const store = useRunningWorkoutStore.getState()
    if (store.runningWorkout) {
      store.removeExerciseSet(exerciseId, setIndex)
    } else {
      setFallbackExercises((prev) =>
        prev.map((exercise) =>
          exercise.sessionId === exerciseId && exercise.sets.length > 1
            ? {
                ...exercise,
                sets: exercise.sets.filter((_, index) => index !== setIndex),
              }
            : exercise
        )
      )
    }
  }, [])

  const finishRestTimer = useCallback(() => {
    setActiveTimer(null)
    setRestDeadlineMs(null)
    vibrateRestDone()
  }, [])

  const startRestTimer = useCallback(
    (setId: string) => {
      if (!restTimerEnabled) return
      const total = defaultRestSeconds
      const deadline = Date.now() + total * 1000
      setActiveTimer(setId)
      setRestTime(total)
      setRestDeadlineMs(deadline)
      scheduleRestNotification(deadline).catch(() => {})
    },
    [restTimerEnabled, defaultRestSeconds]
  )

  const extendRestTimer = useCallback(() => {
    setRestDeadlineMs((current) => {
      if (current == null) return current
      const next = current + 15 * 1000
      scheduleRestNotification(next).catch(() => {})
      return next
    })
  }, [])

  const skipRestTimer = useCallback(() => {
    setActiveTimer(null)
    setRestDeadlineMs(null)
    cancelRestNotification().catch(() => {})
  }, [])

  const finishWorkout = useCallback(
    async (notes?: string) => {
      const result = await stopWorkout(notes)
      if (result) {
        queryClient.invalidateQueries({ queryKey: ownerKeys.records.all })
      }
      return result
    },
    [ownerKeys.records.all, stopWorkout]
  )

  const cancelWorkout = useCallback(() => {
    cancelInStore()
  }, [cancelInStore])

  return {
    // State
    exercises,
    workoutName,
    workoutTag,
    activeTimer,
    restTime,
    restDeadlineMs,
    // Actions
    updateSet,
    toggleSetComplete,
    addSet,
    removeSet,
    startRestTimer,
    finishRestTimer,
    finishWorkout,
    cancelWorkout,
    extendRestTimer,
    skipRestTimer,
  }
}
