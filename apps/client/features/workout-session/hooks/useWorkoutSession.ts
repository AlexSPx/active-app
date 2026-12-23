import { useState, useCallback, useMemo } from 'react'
import type { Exercise, Set } from '../../../types/workout-session'
import { useRunningWorkoutStore, type RunningWorkoutExercise } from '../stores/runningWorkoutStore'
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
      Pick<Set, 'reps' | 'weight' | 'durationSeconds' | 'setType' | 'rir' | 'stagedSet' | 'amrap'>
    >
  ) => void
  toggleSetComplete: (exerciseId: string, setId: string) => void
  addSet: (exerciseId: string, kind?: NewSessionSetKind) => void
  removeSet: (exerciseId: string, setIndex: number) => void
  addSupersetRound: (supersetGroup: string) => void
  removeSupersetRound: (supersetGroup: string) => void
  startRestTimer: (setId: string) => void
  extendRestTimer: () => void
  skipRestTimer: () => void
  finishRestTimer: () => void
  finishWorkout: (notes?: string) => Promise<LocalWorkoutRecordingResult | void>
  cancelWorkout: () => void
}

const exerciseWrapperCache = new WeakMap<RunningWorkoutExercise, Exercise>()

function toSessionExercise(exercise: RunningWorkoutExercise): Exercise {
  const cached = exerciseWrapperCache.get(exercise)
  if (cached) return cached
  const wrapped: Exercise = {
    ...exercise,
    sets: exercise.sessionSets,
  }
  exerciseWrapperCache.set(exercise, wrapped)
  return wrapped
}

function vibrateRestDone() {
  haptics.success()
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const nav = (globalThis as any).navigator
    if (typeof nav?.vibrate === 'function') {
      nav.vibrate(200)
    }
  } catch {
    // ignore web vibration errors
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
  const rest = runningWorkout?.rest
  const activeTimer = rest?.setId ?? null
  // Rest timer configuration from settings
  const restTimerEnabled = useSettingsStore((s) => s.restTimerEnabled)
  const defaultRestSeconds = useSettingsStore((s) => s.restTimerDefaultSeconds)
  const ownerKeys = useProfileQueryKeys()
  const restTime = rest?.durationSeconds ?? defaultRestSeconds
  const restDeadlineMs = rest?.deadlineMs ?? null

  const workoutName = runningWorkout?.name || 'No Workout'
  const workoutTag = 'In Progress'

  const runningExercises = runningWorkout?.exercises
  const exercises = useMemo<Exercise[]>(() => {
    if (runningExercises) {
      return runningExercises.map(toSessionExercise)
    }
    return fallbackExercises
  }, [fallbackExercises, runningExercises])

  const updateSet = useCallback<WorkoutSessionActions['updateSet']>((exerciseId, setId, values) => {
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
        values.stagedSet,
        values.amrap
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
  }, [])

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

  const addSupersetRound = useCallback((supersetGroup: string) => {
    const store = useRunningWorkoutStore.getState()
    if (store.runningWorkout) {
      store.addSupersetRound(supersetGroup)
    } else {
      setFallbackExercises((prev) =>
        prev.map((exercise) =>
          exercise.supersetGroup === supersetGroup
            ? {
                ...exercise,
                sets: addSessionSet(exercise.sets, exercise.sessionId),
              }
            : exercise
        )
      )
    }
  }, [])

  const removeSupersetRound = useCallback((supersetGroup: string) => {
    const store = useRunningWorkoutStore.getState()
    if (store.runningWorkout) {
      store.removeSupersetRound(supersetGroup)
    } else {
      setFallbackExercises((prev) => {
        const members = prev.filter((exercise) => exercise.supersetGroup === supersetGroup)
        if (members.length < 2) return prev
        const minRounds = Math.min(...members.map((exercise) => exercise.sets.length))
        if (minRounds <= 1) return prev
        return prev.map((exercise) =>
          exercise.supersetGroup === supersetGroup
            ? { ...exercise, sets: exercise.sets.slice(0, minRounds - 1) }
            : exercise
        )
      })
    }
  }, [])

  const finishRestTimer = useCallback(() => {
    const store = useRunningWorkoutStore.getState()
    if (!rest || store.runningWorkout?.rest !== rest || rest.deadlineMs > Date.now()) return
    store.setRest(null)
    vibrateRestDone()
  }, [rest])

  const startRestTimer = useCallback(
    (setId: string) => {
      if (!restTimerEnabled) return
      const deadlineMs = Date.now() + defaultRestSeconds * 1000
      const next = { setId, deadlineMs, durationSeconds: defaultRestSeconds }
      useRunningWorkoutStore.getState().setRest(next)
      if (useRunningWorkoutStore.getState().runningWorkout?.rest === next) {
        scheduleRestNotification(deadlineMs).catch(() => {})
      }
    },
    [restTimerEnabled, defaultRestSeconds]
  )

  const extendRestTimer = useCallback(() => {
    const store = useRunningWorkoutStore.getState()
    const current = store.runningWorkout?.rest
    if (!current || current.deadlineMs <= Date.now()) return
    const deadlineMs = current.deadlineMs + 15000
    store.setRest({ ...current, deadlineMs, durationSeconds: current.durationSeconds + 15 })
    scheduleRestNotification(deadlineMs).catch(() => {})
  }, [])

  const skipRestTimer = useCallback(() => {
    useRunningWorkoutStore.getState().setRest(null)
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
    addSupersetRound,
    removeSupersetRound,
    startRestTimer,
    finishRestTimer,
    finishWorkout,
    cancelWorkout,
    extendRestTimer,
    skipRestTimer,
  }
}
