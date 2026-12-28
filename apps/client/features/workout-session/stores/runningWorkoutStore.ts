import { cancelRestNotification } from '../../../services/notificationService'
import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import AsyncStorage from '@react-native-async-storage/async-storage'
import type { ApiExercise, CoachPrescription } from '../../../types/api'
import type {
  WorkoutRecordRequest,
  ExerciseRecord,
  LocalWorkoutRecordingResult,
} from '../../../types/api'
import { WorkoutRepository } from '../../../lib/repositories/WorkoutRepository'
import { getDatabase } from '../../../lib/db/connection'
import { getProfileScope, isCurrentProfile, type ProfileScope } from '../../../lib/profileScope'
import type { FinishedCongratsPayload } from '../../../types/congrats'
import { haptics } from '../../../utils/haptics'

import { supersetPositions } from '../../workouts/supersets'
import type { Set } from '../../../types/workout-session'
import { addSessionSet, hasSetValues, isCompleteDrop, type NewSessionSetKind } from '../utils'

let recordingAttempt = 0
const PERSIST_DEBOUNCE_MS = 400
let persistencePaused = false
let persistenceOperations: Promise<unknown> = Promise.resolve()
let pendingWrite: { name: string; value: string } | null = null
let pendingTimer: ReturnType<typeof setTimeout> | null = null

function clearPendingTimer() {
  if (pendingTimer !== null) {
    clearTimeout(pendingTimer)
    pendingTimer = null
  }
}

function enqueuePersistence<T>(operation: () => Promise<T>): Promise<T> {
  const next = persistenceOperations.then(operation, operation)
  persistenceOperations = next.catch(() => {})
  return next
}

export async function flushRunningWorkoutPersistence(): Promise<void> {
  clearPendingTimer()
  if (pendingWrite && !persistencePaused) {
    const write = pendingWrite
    pendingWrite = null
    await enqueuePersistence(async () => {
      if (!persistencePaused) await AsyncStorage.setItem(write.name, write.value)
    })
    return
  }
  if (persistencePaused) pendingWrite = null
  await persistenceOperations
}

export async function pauseRunningWorkoutPersistence(): Promise<void> {
  persistencePaused = true
  clearPendingTimer()
  pendingWrite = null
  await persistenceOperations
}

export function resumeRunningWorkoutPersistence(): void {
  persistencePaused = false
}

export const runningWorkoutProfileStorage = createJSONStorage(() => ({
  getItem: async (name) => {
    if (pendingWrite?.name === name) await flushRunningWorkoutPersistence()
    await persistenceOperations
    return AsyncStorage.getItem(name)
  },
  setItem: (name, value) => {
    if (persistencePaused) return Promise.resolve()
    if (pendingWrite && pendingWrite.name !== name) {
      void flushRunningWorkoutPersistence()
    }
    clearPendingTimer()
    pendingWrite = { name, value }
    pendingTimer = setTimeout(() => {
      pendingTimer = null
      void flushRunningWorkoutPersistence()
    }, PERSIST_DEBOUNCE_MS)
    ;(pendingTimer as { unref?: () => void }).unref?.()
    return Promise.resolve()
  },
  removeItem: (name) => {
    if (pendingWrite?.name === name) {
      clearPendingTimer()
      pendingWrite = null
    }
    if (persistencePaused) return Promise.resolve()
    return enqueuePersistence(async () => {
      if (!persistencePaused) await AsyncStorage.removeItem(name)
    })
  },
}))

export interface RunningWorkoutExercise extends ApiExercise {
  sessionId: string
  supersetGroup?: string
  coachPrescription?: CoachPrescription
  sets: number
  reps: number
  sessionSets: Set[]
}

interface SessionRest {
  setId: string
  deadlineMs: number
  durationSeconds: number
}

export interface RunningWorkout {
  recordId?: string
  rest?: SessionRest | null
  id: string
  name: string
  startTime: string // Store as ISO string instead of Date object
  exercises: RunningWorkoutExercise[]
  currentExerciseIndex: number
  completedExercises: number
}

function validRest(workout: RunningWorkout, rest = workout.rest): SessionRest | null {
  if (
    !rest ||
    !Number.isFinite(rest.deadlineMs) ||
    rest.deadlineMs <= Date.now() ||
    !Number.isFinite(rest.durationSeconds) ||
    rest.durationSeconds <= 0
  )
    return null
  return workout.exercises.some((exercise) =>
    exercise.sessionSets.some((set) => set.id === rest.setId && set.completed)
  )
    ? rest
    : null
}

interface RunningWorkoutStore {
  setRest: (rest: SessionRest | null) => void
  runningWorkout: RunningWorkout | null
  isRecording: boolean
  recordingError: string | null
  startWorkout: (
    workout: Omit<RunningWorkout, 'startTime' | 'currentExerciseIndex' | 'completedExercises'>
  ) => void
  stopWorkout: (notes?: string) => Promise<LocalWorkoutRecordingResult | void>
  cancelWorkout: () => void
  updateCurrentExercise: (index: number) => void
  completeExercise: () => void
  updateExerciseSet: (
    exerciseId: string,
    setId: string,
    reps: number | null,
    weight: number | null,
    durationSeconds?: number | null,
    setType?: Set['setType'],
    rir?: Set['rir'],
    stagedSet?: Set['stagedSet'],
    amrap?: boolean
  ) => void
  completeSet: (exerciseId: string, setId: string) => void
  removeExerciseSet: (exerciseId: string, setIndex: number) => void
  applyCoachSuggestion: (
    owner: ProfileScope,
    expected: RunningWorkoutExercise[],
    updated: RunningWorkoutExercise[]
  ) => boolean
  appendExercises: (start: string, exercises: ApiExercise[]) => boolean
  addExerciseSet: (exerciseId: string, kind?: NewSessionSetKind) => void
  addSupersetRound: (supersetGroup: string) => void
  removeSupersetRound: (supersetGroup: string) => void
  isWorkoutRunning: () => boolean
  getElapsedTime: () => number
  reset: () => void
}

export const useRunningWorkoutStore = create<RunningWorkoutStore>()(
  persist(
    (set, get) => ({
      runningWorkout: null,
      isRecording: false,
      recordingError: null,

      setRest: (rest) => {
        const workout = get().runningWorkout
        if (!workout) return
        set({ runningWorkout: { ...workout, rest: validRest(workout, rest) } })
        void flushRunningWorkoutPersistence()
      },

      startWorkout: (workout) => {
        recordingAttempt += 1
        // Convert exercises to include session sets
        const exercisesWithSets = workout.exercises.map((exercise) => ({
          ...exercise,
          sessionSets: exercise.coachPrescription
            ? exercise.sessionSets
            : Array.from({ length: exercise.sets }, (_, index) => {
                const prescribed = exercise.sessionSets?.[index]
                return {
                  id: `${exercise.sessionId}-set-${index + 1}`,
                  ...(exercise.sessionSets?.[index]?.setType === 'warmup'
                    ? { setType: 'warmup' as const }
                    : {}),
                  ...(exercise.sessionSets?.[index]?.amrap ? { amrap: true } : {}),
                  ...(prescribed?.target && { target: prescribed.target }),
                  ...(prescribed?.stagedSet && { stagedSet: prescribed.stagedSet }),
                  reps: prescribed?.stagedSet ? prescribed.reps : null,
                  weight: prescribed?.stagedSet ? prescribed.weight : null,
                  durationSeconds:
                    exercise.category === 'CARDIO' ||
                    exercise.coachPrescription?.sets[0]?.kind === 'timed'
                      ? 0
                      : undefined,
                  completed: false,
                }
              }),
        }))

        set({
          runningWorkout: {
            ...workout,
            recordId: `local_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`,
            rest: null,
            exercises: exercisesWithSets,
            startTime: new Date().toISOString(),
            currentExerciseIndex: 0,
            completedExercises: 0,
          },
          isRecording: false,
          recordingError: null,
        })
        void flushRunningWorkoutPersistence()
      },

      stopWorkout: async (notes?: string) => {
        const scope = getProfileScope()
        const state = get()
        const runningWorkout = state.runningWorkout
        if (!runningWorkout || state.isRecording) return
        const attempt = ++recordingAttempt

        try {
          set({ isRecording: true, recordingError: null })
          void flushRunningWorkoutPersistence()

          // Convert running workout to workout record format (strength + cardio)
          const counts = new Map<string, number>()
          const positions = supersetPositions(runningWorkout.exercises)
          const rawRecords = runningWorkout.exercises.map<ExerciseRecord | null>(
            (exercise, index) => {
              const position = positions.get(index)
              const occurrence = counts.get(exercise.id) ?? 0
              counts.set(exercise.id, occurrence + 1)
              const identity = { exerciseId: exercise.id, exerciseName: exercise.name, occurrence }
              const completedSets = exercise.sessionSets.filter((set) => set.completed)
              const isCardio =
                exercise.category === 'CARDIO' ||
                exercise.coachPrescription?.sets[0]?.kind === 'timed'
              if (isCardio) {
                const durations = completedSets
                  .map((s) => (typeof s.durationSeconds === 'number' ? s.durationSeconds : null))
                  .filter((v): v is number => v != null)
                if (durations.length === 0) return null
                return {
                  ...identity,
                  reps: [],
                  weight: [],
                  durationSeconds: durations,
                }
              }
              const repsArr = completedSets.map((set) => set.reps || 0)
              const weightArr = completedSets.map((set) => set.weight || 0)
              const rir = completedSets.map((set) => set.rir ?? null)
              const amrapSetIndices = completedSets.flatMap((set, index) =>
                set.amrap ? [index] : []
              )
              const stagedSets = completedSets.flatMap(({ stagedSet }, setIndex) =>
                stagedSet?.technique === 'drop-set' &&
                stagedSet.efforts.length &&
                stagedSet.efforts.every(isCompleteDrop)
                  ? [{ setIndex, technique: stagedSet.technique, efforts: stagedSet.efforts }]
                  : []
              )
              if (repsArr.length === 0) return null
              return {
                ...identity,
                ...(position
                  ? {
                      superset: {
                        ...position,
                        rounds: exercise.sessionSets.flatMap((set, i) =>
                          set.completed ? [i + 1] : []
                        ),
                      },
                    }
                  : {}),
                warmupSetIndices: completedSets.flatMap((set, i) =>
                  set.setType === 'warmup' ? [i] : []
                ),
                ...(rir.some((value) => value !== null) ? { rir } : {}),
                ...(amrapSetIndices.length ? { amrapSetIndices } : {}),
                ...(stagedSets.length ? { stagedSets } : {}),
                reps: repsArr,
                weight: weightArr,
              }
            }
          )
          const exerciseRecords = rawRecords.filter((record) => record !== null)
          if (!exerciseRecords.length) {
            set({ isRecording: false, recordingError: 'Complete at least one set to save.' })
            return
          }

          const toLocalDateTime = (date: Date) => {
            const pad = (n: number) => String(n).padStart(2, '0')
            return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
              date.getHours()
            )}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
          }

          const workoutRecord: WorkoutRecordRequest = {
            workoutId: runningWorkout.id,
            exerciseRecords,
            notes,
            startTime: toLocalDateTime(new Date(runningWorkout.startTime)),
          }

          // Save to local SQLite FIRST, then queue for server sync.
          // This guarantees no data loss even if the app is offline.
          const db = await getDatabase()
          if (attempt !== recordingAttempt) return
          if (!isCurrentProfile(scope)) {
            set({ isRecording: false })
            return
          }
          const currentWorkout = get().runningWorkout
          if (!currentWorkout || currentWorkout.startTime !== runningWorkout.startTime) {
            set({ isRecording: false })
            return
          }
          const workoutRepo = new WorkoutRepository(db)
          const result = await workoutRepo.recordWorkout(
            { ...workoutRecord, workoutId: currentWorkout.id },
            runningWorkout.name || 'Workout',
            runningWorkout.recordId ?? `local_session_${Date.parse(runningWorkout.startTime)}`
          )
          if (attempt !== recordingAttempt) return
          if (!isCurrentProfile(scope)) {
            set({ isRecording: false })
            return result
          }
          if (get().runningWorkout?.startTime !== currentWorkout.startTime) {
            set({ isRecording: false })
            return result
          }

          void cancelRestNotification()
          // Clear the running workout after successful local save
          set({ runningWorkout: null, isRecording: false })
          await flushRunningWorkoutPersistence()
          haptics.success()

          return result
        } catch (error) {
          if (attempt !== recordingAttempt) return
          if (!isCurrentProfile(scope)) {
            set({ isRecording: false })
            return
          }
          const currentWorkout = get().runningWorkout
          if (!currentWorkout || currentWorkout.startTime !== runningWorkout.startTime) {
            set({ isRecording: false })
            return
          }
          console.error('Failed to record workout:', error)
          const errorMessage = error instanceof Error ? error.message : 'Failed to record workout'
          set({ recordingError: errorMessage, isRecording: false })
          await flushRunningWorkoutPersistence()
        }
      },

      // Discard the current running workout without recording
      cancelWorkout: () => {
        void cancelRestNotification()
        recordingAttempt += 1
        set({ runningWorkout: null, isRecording: false, recordingError: null })
        void flushRunningWorkoutPersistence()
      },

      updateCurrentExercise: (index) => {
        const state = get()
        if (state.runningWorkout) {
          set({
            runningWorkout: {
              ...state.runningWorkout,
              currentExerciseIndex: index,
            },
          })
        }
      },

      completeExercise: () => {
        const state = get()
        if (state.runningWorkout) {
          const newCompletedCount = state.runningWorkout.completedExercises + 1
          const nextExerciseIndex = Math.min(
            state.runningWorkout.currentExerciseIndex + 1,
            state.runningWorkout.exercises.length - 1
          )

          set({
            runningWorkout: {
              ...state.runningWorkout,
              completedExercises: newCompletedCount,
              currentExerciseIndex: nextExerciseIndex,
            },
          })
        }
      },

      updateExerciseSet: (
        exerciseId,
        setId,
        reps,
        weight,
        durationSeconds,
        setType,
        rir,
        stagedSet,
        amrap
      ) => {
        const state = get()
        if (state.runningWorkout) {
          const updatedExercises = state.runningWorkout.exercises.map((exercise) => {
            if (exercise.sessionId === exerciseId) {
              return {
                ...exercise,
                sessionSets: exercise.sessionSets.map((set) => {
                  if (set.id === setId) {
                    const updatedSet = {
                      ...set,
                      setType: setType ?? set.setType,
                      ...(amrap !== undefined ? { amrap } : {}),
                      ...(rir !== undefined ? { rir } : {}),
                      ...(stagedSet !== undefined ? { stagedSet } : {}),
                      reps,
                      weight,
                      durationSeconds:
                        durationSeconds === undefined ? set.durationSeconds : durationSeconds,
                    }
                    return {
                      ...updatedSet,
                      completed:
                        set.completed &&
                        hasSetValues(
                          exercise.category,
                          updatedSet,
                          exercise.coachPrescription?.sets[0]?.kind === 'timed'
                        ),
                    }
                  }
                  return set
                }),
              }
            }
            return exercise
          })

          set({
            runningWorkout: {
              ...state.runningWorkout,
              exercises: updatedExercises,
              rest: validRest({ ...state.runningWorkout, exercises: updatedExercises }),
            },
          })
        }
      },

      completeSet: (exerciseId, setId) => {
        const state = get()
        if (state.runningWorkout) {
          const updatedExercises = state.runningWorkout.exercises.map((exercise) => {
            if (exercise.sessionId === exerciseId) {
              return {
                ...exercise,
                sessionSets: exercise.sessionSets.map((set) => {
                  if (set.id === setId) {
                    if (
                      !set.completed &&
                      !hasSetValues(
                        exercise.category,
                        set,
                        exercise.coachPrescription?.sets[0]?.kind === 'timed'
                      )
                    ) {
                      haptics.error()
                      return set
                    }
                    const newCompleted = !set.completed
                    if (newCompleted) {
                      haptics.success()
                    }
                    return { ...set, completed: newCompleted }
                  }
                  return set
                }),
              }
            }
            return exercise
          })

          set({
            runningWorkout: {
              ...state.runningWorkout,
              exercises: updatedExercises,
              rest: validRest({ ...state.runningWorkout, exercises: updatedExercises }),
            },
          })
        }
      },

      removeExerciseSet: (exerciseId, setIndex) => {
        const state = get()
        if (state.runningWorkout) {
          const updatedExercises = state.runningWorkout.exercises.map((exercise) => {
            if (exercise.sessionId !== exerciseId || exercise.sessionSets.length <= 1)
              return exercise
            return {
              ...exercise,
              sessionSets: exercise.sessionSets.filter((_, index) => index !== setIndex),
            }
          })

          set({
            runningWorkout: {
              ...state.runningWorkout,
              exercises: updatedExercises,
              rest: validRest({ ...state.runningWorkout, exercises: updatedExercises }),
            },
          })
        }
      },

      applyCoachSuggestion: (owner, expected, updated) => {
        const { runningWorkout, isRecording } = get()
        // Timer changes can coexist with a preview. Any edit to the exercise list invalidates it.
        if (!isCurrentProfile(owner) || isRecording || runningWorkout?.exercises !== expected)
          return false
        // Preserve the occurrence and identity of checked work, including warm-ups and drops.
        if (
          updated.length !== expected.length ||
          expected.some((exercise, index) => {
            const next = updated[index]
            return (
              next?.sessionId !== exercise.sessionId ||
              exercise.sessionSets.some(
                (row, i) =>
                  row.completed && (next.id !== exercise.id || next.sessionSets[i] !== row)
              )
            )
          })
        )
          return false
        set({ runningWorkout: { ...runningWorkout, exercises: updated } })
        void flushRunningWorkoutPersistence()
        return true
      },

      appendExercises: (start, exercises) => {
        const { runningWorkout, isRecording } = get()
        if (
          !runningWorkout ||
          isRecording ||
          runningWorkout.startTime !== start ||
          !exercises.length
        )
          return false
        const extra = exercises.map((exercise, index) => {
          const sessionId = `extra-${runningWorkout.exercises.length + index}-${exercise.id}`
          return {
            ...exercise,
            sessionId,
            sets: 1,
            reps: 0,
            sessionSets: [
              {
                id: sessionId + '-set-1',
                weight: null,
                reps: null,
                completed: false,
                ...(exercise.category === 'CARDIO' ? { durationSeconds: 0 } : {}),
              },
            ],
          }
        })
        set({
          runningWorkout: { ...runningWorkout, exercises: [...runningWorkout.exercises, ...extra] },
        })
        void flushRunningWorkoutPersistence()
        return true
      },

      addExerciseSet: (exerciseId, kind) => {
        const state = get()
        if (state.runningWorkout) {
          const updatedExercises = state.runningWorkout.exercises.map((exercise) => {
            if (exercise.sessionId === exerciseId) {
              const timed =
                exercise.category === 'CARDIO' ||
                exercise.coachPrescription?.sets[0]?.kind === 'timed'
              return {
                ...exercise,
                sessionSets: addSessionSet(
                  exercise.sessionSets,
                  exercise.sessionId,
                  kind,
                  timed ? 0 : undefined
                ),
              }
            }
            return exercise
          })

          set({
            runningWorkout: {
              ...state.runningWorkout,
              exercises: updatedExercises,
            },
          })
        }
      },

      addSupersetRound: (supersetGroup) => {
        const state = get()
        if (!state.runningWorkout || !supersetGroup) return
        const members = state.runningWorkout.exercises.filter(
          (exercise) => exercise.supersetGroup === supersetGroup
        )
        if (members.length < 2) return
        const updatedExercises = state.runningWorkout.exercises.map((exercise) => {
          if (exercise.supersetGroup !== supersetGroup) return exercise
          const nextSets = addSessionSet(exercise.sessionSets, exercise.sessionId)
          return {
            ...exercise,
            sets: nextSets.length,
            sessionSets: nextSets,
          }
        })
        set({
          runningWorkout: {
            ...state.runningWorkout,
            exercises: updatedExercises,
          },
        })
        void flushRunningWorkoutPersistence()
      },

      removeSupersetRound: (supersetGroup) => {
        const state = get()
        if (!state.runningWorkout || !supersetGroup) return
        const members = state.runningWorkout.exercises.filter(
          (exercise) => exercise.supersetGroup === supersetGroup
        )
        if (members.length < 2) return
        const minRounds = Math.min(...members.map((exercise) => exercise.sessionSets.length))
        if (minRounds <= 1) return
        const targetRounds = minRounds - 1
        const updatedExercises = state.runningWorkout.exercises.map((exercise) => {
          if (exercise.supersetGroup !== supersetGroup) return exercise
          const nextSets = exercise.sessionSets.slice(0, targetRounds)
          return {
            ...exercise,
            sets: nextSets.length,
            sessionSets: nextSets,
          }
        })
        set({
          runningWorkout: {
            ...state.runningWorkout,
            exercises: updatedExercises,
            rest: validRest({ ...state.runningWorkout, exercises: updatedExercises }),
          },
        })
        void flushRunningWorkoutPersistence()
      },

      isWorkoutRunning: () => {
        return get().runningWorkout !== null
      },

      getElapsedTime: () => {
        const state = get()
        if (state.runningWorkout) {
          return Date.now() - new Date(state.runningWorkout.startTime).getTime()
        }
        return 0
      },

      reset: () => {
        recordingAttempt += 1
        set({
          runningWorkout: null,
          isRecording: false,
          recordingError: null,
        })
        void flushRunningWorkoutPersistence()
      },
    }),
    {
      name: 'running-workout-storage',
      storage: runningWorkoutProfileStorage,
      skipHydration: true,
      merge: (persistedState, currentState) => {
        // Older snapshots have no rest or record ID. Keep their sets and derive
        // a repeatable ID even if the process exits before the next write.
        const saved = persistedState as Partial<RunningWorkoutStore> | undefined
        const workout = saved?.runningWorkout
        return {
          ...currentState,
          runningWorkout: workout
            ? {
                ...workout,
                rest: validRest(workout),
                recordId: workout.recordId ?? `local_session_${Date.parse(workout.startTime)}`,
              }
            : null,
          isRecording: false,
          recordingError: saved?.recordingError ?? null,
        }
      },
      partialize: (state) => ({
        runningWorkout: state.runningWorkout,
        recordingError: state.recordingError,
      }),
    }
  )
)

export function remapRunningWorkoutId(oldId: string, newId: string): void {
  const runningWorkout = useRunningWorkoutStore.getState().runningWorkout
  if (runningWorkout?.id !== oldId) return

  useRunningWorkoutStore.setState({
    runningWorkout: { ...runningWorkout, id: newId },
  })
}
