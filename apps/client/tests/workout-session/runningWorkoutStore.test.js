jest.mock('../../services/notificationService', () => ({ cancelRestNotification: jest.fn() }))
const { cancelRestNotification } = require('../../services/notificationService')
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
)
jest.mock('../../lib/db/connection', () => ({ getDatabase: jest.fn() }))
jest.mock('../../lib/repositories/WorkoutRepository', () => ({ WorkoutRepository: jest.fn() }))
jest.mock('../../lib/sync', () => ({
  syncEngine: { resolveId: jest.fn((_table, id) => id) },
}))
jest.mock('../../utils/haptics', () => ({ haptics: { success: jest.fn(), error: jest.fn() } }))

const AsyncStorage = require('@react-native-async-storage/async-storage')
const { getDatabase } = require('../../lib/db/connection')
const { WorkoutRepository } = require('../../lib/repositories/WorkoutRepository')
const { syncEngine } = require('../../lib/sync')
const {
  useRunningWorkoutStore,
  remapRunningWorkoutId,
  flushRunningWorkoutPersistence,
} = require('../../features/workout-session/stores/runningWorkoutStore')

describe('running workout ID remapping', () => {
  beforeEach(async () => {
    jest.clearAllMocks()
    await useRunningWorkoutStore.persist.clearStorage()
    await useRunningWorkoutStore.persist.rehydrate()
    await useRunningWorkoutStore.persist.clearStorage()
    syncEngine.resolveId.mockImplementation((_table, id) => id)
    useRunningWorkoutStore.setState({
      runningWorkout: {
        id: 'local_workout_active',
        name: 'Workout',
        startTime: '2026-09-26T10:00:00.000Z',
        exercises: [
          {
            id: 'squat',
            name: 'Squat',
            sessionId: 'squat-1',
            category: 'STRENGTH',
            sessionSets: [{ id: 'set-1', reps: 8, weight: 60, completed: true }],
          },
        ],
        currentExerciseIndex: 0,
        completedExercises: 0,
      },
      isRecording: false,
      recordingError: null,
    })
  })

  it('refuses to persist an empty session, even with values typed', async () => {
    const store = useRunningWorkoutStore.getState()
    store.completeSet('squat-1', 'set-1')
    await store.stopWorkout()
    expect(getDatabase).not.toHaveBeenCalled()
    expect(useRunningWorkoutStore.getState().runningWorkout).not.toBeNull()
    expect(useRunningWorkoutStore.getState().isRecording).toBe(false)
  })

  it('keeps instance identity when the first occurrence is skipped, including session additions', async () => {
    const store = useRunningWorkoutStore.getState()
    const recordWorkout = jest.fn().mockResolvedValue({ kind: 'local', workoutRecord: { id: 'r' } })
    getDatabase.mockResolvedValue({})
    WorkoutRepository.mockImplementation(() => ({ recordWorkout }))
    store.startWorkout({
      id: 's',
      name: 'Test',
      exercises: [
        { id: 'press', sessionId: 'a', category: 'STRENGTH', sets: 1 },
        {
          id: 'press',
          sessionId: 'b',
          category: 'STRENGTH',
          sets: 3,
          sessionSets: [{}, { setType: 'warmup' }, {}],
        },
      ],
    })
    const start = useRunningWorkoutStore.getState().runningWorkout.startTime
    const row = { id: 'press', name: 'Bench', category: 'STRENGTH' }
    expect(store.appendExercises('expired', [row])).toBe(false)
    expect(store.appendExercises(start, [row])).toBe(true)
    const extra = useRunningWorkoutStore.getState().runningWorkout.exercises[2]
    expect(extra.sessionSets[0].completed).toBe(false)
    store.updateExerciseSet('b', 'b-set-2', 10, 20)
    store.completeSet('b', 'b-set-2')
    store.updateExerciseSet('b', 'b-set-3', 8, 60)
    store.completeSet('b', 'b-set-3')
    await store.stopWorkout()
    expect(recordWorkout.mock.calls[0][0].exerciseRecords).toEqual([
      expect.objectContaining({
        exerciseId: 'press',
        occurrence: 1,
        weight: [20, 60],
        reps: [10, 8],
        warmupSetIndices: [0],
      }),
    ])
  })

  it('clears the rest alert on discard', () => {
    useRunningWorkoutStore.getState().cancelWorkout()
    expect(cancelRestNotification).toHaveBeenCalledTimes(1)
  })

  it('keeps at least one set in each active exercise', () => {
    useRunningWorkoutStore.setState((state) => ({
      runningWorkout: {
        ...state.runningWorkout,
        exercises: [
          {
            sessionId: 'exercise_1',
            sessionSets: [
              { id: 'set_1', reps: null, weight: null, completed: false },
              { id: 'set_2', reps: null, weight: null, completed: false },
            ],
          },
        ],
      },
    }))

    useRunningWorkoutStore.getState().removeExerciseSet('exercise_1', 0)
    expect(useRunningWorkoutStore.getState().runningWorkout.exercises[0].sessionSets).toHaveLength(
      1
    )
    useRunningWorkoutStore.getState().removeExerciseSet('exercise_1', 0)
    expect(useRunningWorkoutStore.getState().runningWorkout.exercises[0].sessionSets).toHaveLength(
      1
    )
  })

  it('recovers staged efforts and records them under one completed set', async () => {
    const recordWorkout = jest.fn(async () => ({ kind: 'local', workoutRecord: { id: 'record' } }))
    getDatabase.mockResolvedValue({})
    WorkoutRepository.mockImplementation(() => ({ recordWorkout }))
    useRunningWorkoutStore.setState((state) => ({
      runningWorkout: {
        ...state.runningWorkout,
        exercises: [
          {
            id: 'squat',
            sessionId: 'squat-session',
            category: 'STRENGTH',
            sessionSets: [
              { id: 'skipped', reps: null, weight: null, completed: false },
              { id: 'set', reps: 8, weight: 80, completed: false },
            ],
          },
        ],
      },
    }))
    const efforts = [
      { weight: 60, reps: 5 },
      { weight: 40, reps: 6 },
    ]
    const stagedSet = { technique: 'drop-set', efforts }
    const store = useRunningWorkoutStore.getState()
    store.updateExerciseSet('squat-session', 'set', 8, 80, undefined, undefined, undefined, {
      ...stagedSet,
      efforts: [efforts[0], { ...efforts[1], reps: null }],
    })
    store.completeSet('squat-session', 'set')
    expect(
      useRunningWorkoutStore.getState().runningWorkout.exercises[0].sessionSets[1].completed
    ).toBe(false)

    store.updateExerciseSet(
      'squat-session',
      'set',
      8,
      80,
      undefined,
      undefined,
      undefined,
      stagedSet
    )
    await useRunningWorkoutStore.persist.rehydrate()
    store.completeSet('squat-session', 'set')
    await store.stopWorkout()
    expect(cancelRestNotification).toHaveBeenCalledTimes(1)

    expect(recordWorkout).toHaveBeenCalledWith(
      expect.objectContaining({
        exerciseRecords: [
          {
            exerciseId: 'squat',
            occurrence: 0,
            warmupSetIndices: [],
            reps: [8],
            weight: [80],
            stagedSets: [{ setIndex: 0, ...stagedSet }],
          },
        ],
      }),
      'Workout',
      expect.stringMatching(/^local_/)
    )
  })

  it('records against the current server ID after the workout is remapped', async () => {
    const result = { kind: 'local', workoutRecord: { id: 'record_1' } }
    const recordWorkout = jest.fn(async () => result)
    getDatabase.mockImplementation(async () => {
      remapRunningWorkoutId('local_workout_active', 'server_workout_active')
      return {}
    })
    WorkoutRepository.mockImplementation(() => ({ recordWorkout }))

    await useRunningWorkoutStore.getState().stopWorkout()

    expect(recordWorkout).toHaveBeenCalledWith(
      expect.objectContaining({ workoutId: 'server_workout_active' }),
      'Workout',
      expect.stringMatching(/^local_/)
    )
  })

  it('requires actual AMRAP reps and records AMRAP and RIR at the completed set position', async () => {
    const recordWorkout = jest
      .fn()
      .mockResolvedValue({ kind: 'local', workoutRecord: { id: 'record' } })
    getDatabase.mockResolvedValue({})
    WorkoutRepository.mockImplementation(() => ({ recordWorkout }))
    const store = useRunningWorkoutStore.getState()
    store.startWorkout({
      id: 'workout',
      name: 'Workout',
      exercises: [
        {
          id: 'squat',
          sessionId: 'squat',
          category: 'STRENGTH',
          sets: 3,
          sessionSets: [{}, {}, { amrap: true }],
        },
      ],
    })
    store.updateExerciseSet('squat', 'squat-set-1', 8, 60)
    store.completeSet('squat', 'squat-set-1')
    store.updateExerciseSet('squat', 'squat-set-3', null, 65, undefined, undefined, 0)
    store.completeSet('squat', 'squat-set-3')
    const amrap = useRunningWorkoutStore.getState().runningWorkout.exercises[0].sessionSets[2]
    expect(amrap).toMatchObject({ amrap: true, reps: null, completed: false, rir: 0 })
    store.updateExerciseSet('squat', 'squat-set-3', 9, 65)
    store.completeSet('squat', 'squat-set-3')
    store.updateExerciseSet('squat', 'squat-set-2', 7, 70, undefined, undefined, 3)
    store.addExerciseSet('squat', 'amrap')
    store.updateExerciseSet('squat', 'squat-set-4', 12, 0)
    store.completeSet('squat', 'squat-set-4')

    await store.stopWorkout()

    expect(recordWorkout).toHaveBeenCalledWith(
      expect.objectContaining({
        exerciseRecords: [
          {
            exerciseId: 'squat',
            occurrence: 0,
            warmupSetIndices: [],
            reps: [8, 9, 12],
            weight: [60, 65, 0],
            rir: [null, 0, null],
            amrapSetIndices: [1, 2],
          },
        ],
      }),
      'Workout',
      expect.stringMatching(/^local_/)
    )
  })

  it('keeps the session and records a retryable error when saving fails', async () => {
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {})
    const error = new Error('FOREIGN KEY constraint failed')
    getDatabase.mockResolvedValue({})
    WorkoutRepository.mockImplementation(() => ({
      recordWorkout: jest.fn().mockRejectedValue(error),
    }))

    try {
      await useRunningWorkoutStore.getState().stopWorkout()

      expect(useRunningWorkoutStore.getState().runningWorkout.id).toBe('local_workout_active')
      expect(cancelRestNotification).not.toHaveBeenCalled()
      expect(useRunningWorkoutStore.getState().recordingError).toBe(error.message)
      expect(useRunningWorkoutStore.getState().isRecording).toBe(false)
    } finally {
      errorSpy.mockRestore()
    }
  })

  it('ignores repeated Finish calls while a save is in progress', async () => {
    let resolveRecord
    const result = { kind: 'local', workoutRecord: { id: 'record_once' } }
    const recordWorkout = jest.fn(
      () =>
        new Promise((resolve) => {
          resolveRecord = resolve
        })
    )
    getDatabase.mockResolvedValue({})
    WorkoutRepository.mockImplementation(() => ({ recordWorkout }))

    const firstFinish = useRunningWorkoutStore.getState().stopWorkout()
    const secondFinish = useRunningWorkoutStore.getState().stopWorkout()
    await Promise.resolve()
    await Promise.resolve()

    expect(recordWorkout).toHaveBeenCalledTimes(1)
    await expect(secondFinish).resolves.toBeUndefined()
    resolveRecord(result)
    await expect(firstFinish).resolves.toEqual(result)
    expect(useRunningWorkoutStore.getState().runningWorkout).toBeNull()
  })

  it('does not let an older save clear a replacement session or its recording state', async () => {
    const pendingSaves = []
    const recordWorkout = jest.fn(
      () =>
        new Promise((resolve) => {
          pendingSaves.push(resolve)
        })
    )
    getDatabase.mockResolvedValue({})
    WorkoutRepository.mockImplementation(() => ({ recordWorkout }))

    const firstFinish = useRunningWorkoutStore.getState().stopWorkout()
    await Promise.resolve()
    expect(recordWorkout).toHaveBeenCalledTimes(1)

    useRunningWorkoutStore.getState().startWorkout({
      id: 'replacement_workout',
      name: 'Replacement',
      exercises: [{ id: 'squat', sessionId: 'replacement', category: 'STRENGTH', sets: 1 }],
    })
    useRunningWorkoutStore.getState().updateExerciseSet('replacement', 'replacement-set-1', 8, 60)
    useRunningWorkoutStore.getState().completeSet('replacement', 'replacement-set-1')
    const replacementStartTime = useRunningWorkoutStore.getState().runningWorkout.startTime
    const replacementFinish = useRunningWorkoutStore.getState().stopWorkout()
    await Promise.resolve()
    expect(recordWorkout).toHaveBeenCalledTimes(2)

    pendingSaves[0]({ kind: 'local', workoutRecord: { id: 'old_record' } })
    await expect(firstFinish).resolves.toBeUndefined()
    expect(useRunningWorkoutStore.getState().runningWorkout.startTime).toBe(replacementStartTime)
    expect(useRunningWorkoutStore.getState().isRecording).toBe(true)

    pendingSaves[1]({ kind: 'local', workoutRecord: { id: 'replacement_record' } })
    await replacementFinish
    expect(useRunningWorkoutStore.getState().runningWorkout).toBeNull()
    expect(useRunningWorkoutStore.getState().isRecording).toBe(false)
  })

  it('resolves a persisted session when sync replays its ID remap after hydration', async () => {
    await useRunningWorkoutStore.persist.clearStorage()
    const workout = {
      id: 'local_workout_active',
      name: 'Workout',
      startTime: '2026-09-26T10:00:00.000Z',
      exercises: [],
      currentExerciseIndex: 0,
      completedExercises: 0,
    }
    await AsyncStorage.setItem(
      'running-workout-storage',
      JSON.stringify({ state: { runningWorkout: workout, recordingError: null }, version: 0 })
    )
    syncEngine.resolveId.mockReturnValueOnce('server_workout_active')

    await useRunningWorkoutStore.persist.rehydrate()
    const restoredWorkout = useRunningWorkoutStore.getState().runningWorkout
    expect(restoredWorkout.id).toBe('local_workout_active')
    expect(restoredWorkout.rest).toBeNull()
    expect(restoredWorkout.recordId).toBe(`local_session_${Date.parse(workout.startTime)}`)

    const resolvedId = syncEngine.resolveId('workouts', restoredWorkout.id)
    if (resolvedId !== restoredWorkout.id) {
      remapRunningWorkoutId(restoredWorkout.id, resolvedId)
    }

    expect(useRunningWorkoutStore.getState().runningWorkout.id).toBe('server_workout_active')
  })
})

describe('set completion values', () => {
  const { haptics } = require('../../utils/haptics')
  const readSet = () => useRunningWorkoutStore.getState().runningWorkout.exercises[0].sessionSets[0]
  const store = () => useRunningWorkoutStore.getState()

  beforeEach(() => {
    jest.clearAllMocks()
    useRunningWorkoutStore.setState({
      runningWorkout: {
        exercises: [
          {
            sessionId: 'exercise',
            category: 'STRENGTH',
            sessionSets: [{ id: 'set', reps: null, weight: null, completed: false }],
          },
        ],
      },
    })
  })

  it('inserts a warm-up before the next working set and appends a regular set', () => {
    store().addExerciseSet('exercise', 'warmup')
    store().addExerciseSet('exercise')

    const sets = store().runningWorkout.exercises[0].sessionSets
    expect(sets.map(({ id, setType }) => [id, setType])).toEqual([
      ['exercise-set-2', 'warmup'],
      ['set', undefined],
      ['exercise-set-3', undefined],
    ])
  })

  it.each([
    [null, null],
    [5, null],
    [null, 20],
    [0, 20],
  ])('rejects incomplete strength values (%s, %s) with error haptics', (reps, weight) => {
    store().updateExerciseSet('exercise', 'set', reps, weight)
    store().completeSet('exercise', 'set')
    expect(readSet().completed).toBe(false)
    expect(haptics.error).toHaveBeenCalledTimes(1)
    expect(haptics.success).not.toHaveBeenCalled()
  })

  it.each([
    [null, 20],
    [5, null],
  ])('unmarks a completed set when a value is cleared', (reps, weight) => {
    store().updateExerciseSet('exercise', 'set', 5, 20)
    store().completeSet('exercise', 'set')
    expect(readSet().completed).toBe(true)
    store().updateExerciseSet('exercise', 'set', reps, weight)
    expect(readSet().completed).toBe(false)
  })

  it('allows zero weight and valid edits, and toggles completion off', () => {
    store().updateExerciseSet('exercise', 'set', 5, 0)
    store().completeSet('exercise', 'set')
    expect(readSet().completed).toBe(true)
    store().updateExerciseSet('exercise', 'set', 10, 0)
    expect(readSet().completed).toBe(true)
    store().completeSet('exercise', 'set')
    expect(readSet().completed).toBe(false)
  })

  it('requires cardio duration and unmarks it when cleared or reset to zero', () => {
    useRunningWorkoutStore.setState((state) => ({
      runningWorkout: {
        ...state.runningWorkout,
        exercises: [{ ...state.runningWorkout.exercises[0], category: 'CARDIO' }],
      },
    }))
    store().completeSet('exercise', 'set')
    expect(readSet().completed).toBe(false)
    expect(haptics.error).toHaveBeenCalledTimes(1)
    for (const cleared of [null, 0]) {
      store().updateExerciseSet('exercise', 'set', null, null, 60)
      store().completeSet('exercise', 'set')
      expect(readSet().completed).toBe(true)
      store().updateExerciseSet('exercise', 'set', null, null, cleared)
      expect(readSet().completed).toBe(false)
    }
  })
})

test('a timed static prescription completes and records duration without changing its category', async () => {
  const recordWorkout = jest.fn(async () => ({ kind: 'local', workoutRecord: { id: 'record' } }))
  getDatabase.mockResolvedValue({})
  WorkoutRepository.mockImplementation(() => ({ recordWorkout }))
  const prescription = {
    sets: [{ kind: 'timed', durationSeconds: 45 }],
    guidance: { restSeconds: 60 },
  }
  useRunningWorkoutStore.getState().startWorkout({
    id: 'workout',
    name: 'Static',
    exercises: [
      {
        id: 'plank',
        sessionId: 'plank-session',
        category: 'STRENGTH',
        sets: 1,
        reps: 0,
        coachPrescription: prescription,
        sessionSets: [
          { id: 'set', reps: null, weight: null, durationSeconds: 45, completed: false },
        ],
      },
    ],
  })
  useRunningWorkoutStore.getState().completeSet('plank-session', 'set')
  expect(useRunningWorkoutStore.getState().runningWorkout.exercises[0]).toMatchObject({
    category: 'STRENGTH',
    coachPrescription: prescription,
    sessionSets: [{ completed: true }],
  })
  await useRunningWorkoutStore.getState().stopWorkout()
  expect(recordWorkout).toHaveBeenCalledWith(
    expect.objectContaining({
      exerciseRecords: [
        expect.objectContaining({
          exerciseId: 'plank',
          reps: [],
          weight: [],
          durationSeconds: [45],
        }),
      ],
    }),
    'Static',
    expect.stringMatching(/^local_/)
  )
})

test('debounces rapid set edits into a single AsyncStorage write and flushes on demand', async () => {
  await flushRunningWorkoutPersistence()
  useRunningWorkoutStore.setState({
    runningWorkout: {
      id: 'debounce-workout',
      name: 'Debounce',
      startTime: '2026-09-26T10:00:00.000Z',
      exercises: [
        {
          id: 'squat',
          sessionId: 'squat-session',
          category: 'STRENGTH',
          sessionSets: [{ id: 'set-1', reps: null, weight: null, completed: false }],
        },
      ],
      currentExerciseIndex: 0,
      completedExercises: 0,
    },
    isRecording: false,
    recordingError: null,
  })
  await flushRunningWorkoutPersistence()
  AsyncStorage.setItem.mockClear()

  const store = useRunningWorkoutStore.getState()
  store.updateExerciseSet('squat-session', 'set-1', 5, 100)
  store.updateExerciseSet('squat-session', 'set-1', 6, 100)
  store.updateExerciseSet('squat-session', 'set-1', 8, 105)

  expect(AsyncStorage.setItem).not.toHaveBeenCalled()
  await flushRunningWorkoutPersistence()
  expect(AsyncStorage.setItem).toHaveBeenCalledTimes(1)
  const persisted = JSON.parse(AsyncStorage.setItem.mock.calls[0][1])
  expect(persisted.state.runningWorkout.exercises[0].sessionSets[0]).toMatchObject({
    reps: 8,
    weight: 105,
  })
})
