jest.mock('../../services/notificationService', () => ({
  scheduleRestNotification: jest.fn(async () => {}),
  cancelRestNotification: jest.fn(async () => {}),
}))
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
)
jest.mock('../../lib/db/connection', () => ({ getDatabase: jest.fn() }))
jest.mock('../../lib/repositories/WorkoutRepository', () => ({ WorkoutRepository: jest.fn() }))
jest.mock('../../lib/sync', () => ({
  syncEngine: { resolveId: jest.fn((_table, id) => id) },
}))
jest.mock('../../utils/haptics', () => ({
  haptics: { light: jest.fn(), selection: jest.fn(), success: jest.fn(), error: jest.fn() },
}))
jest.mock('../../features/settings/stores/settingsStore', () => ({
  useSettingsStore: (selector) =>
    selector({
      bodyWeightUnit: 'kg',
      showRir: false,
      restTimerEnabled: true,
      restTimerDefaultSeconds: 90,
    }),
}))
jest.mock('../../components/ui/useCadenceColors', () => ({
  useCadenceColors: () => ({
    accent: '#543363',
    onAccent: '#ffffff',
    foreground: '#2d2235',
    muted: '#695774',
    trend: '#17624b',
  }),
}))
jest.mock('uniwind', () => ({
  useCSSVariable: () => '#183f35',
}))
jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: {
    View: require('react-native').View,
    createAnimatedComponent: (Component) => Component,
  },
  useAnimatedStyle: (cb) => cb(),
  useReducedMotion: () => true,
  useSharedValue: (v) => require('react').useRef({ value: v }).current,
  withSequence: (...vals) => vals.at(-1),
  withSpring: (v) => v,
  withTiming: (v) => v,
}))
jest.mock('../../components/ui/Controls', () => {
  const React = require('react')
  return {
    Button: (props) => React.createElement('Button', props, props.children),
    TextField: (props) => React.createElement('TextField', props),
    UiText: (props) => React.createElement('UiText', props, props.children),
  }
})
jest.mock('../../components/ui/icons', () => ({
  Check: 'Check',
  CirclePlay: 'CirclePlay',
  Minus: 'Minus',
  Plus: 'Plus',
  Repeat: 'Repeat',
  Timer: 'Timer',
}))
jest.mock('../../features/workout-session/components/PlateCalculator', () => ({
  PlateCalculator: 'PlateCalculator',
}))

const React = require('react')
const { act, create } = require('react-test-renderer')
const { getDatabase } = require('../../lib/db/connection')
const { WorkoutRepository } = require('../../lib/repositories/WorkoutRepository')
const {
  WorkoutSessionSuperset,
} = require('../../features/workout-session/components/WorkoutSessionSuperset')
const {
  useRunningWorkoutStore,
  flushRunningWorkoutPersistence,
} = require('../../features/workout-session/stores/runningWorkoutStore')
const { previousByExercise } = require('../../features/workout-session/previous')
const { getRestTimerNextStepText } = require('../../features/workout-session/utils')

beforeAll(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true
})

beforeEach(async () => {
  jest.clearAllMocks()
  await useRunningWorkoutStore.persist.clearStorage()
  useRunningWorkoutStore.getState().reset()
})

function makeSupersetExercises(rounds = 3) {
  return [
    {
      id: 'incline',
      sessionId: 'ex-incline',
      name: 'Incline dumbbell press',
      category: 'STRENGTH',
      equipment: 'DUMBBELL',
      primaryMuscles: ['chest'],
      secondaryMuscles: [],
      instructions: [],
      level: 'INTERMEDIATE',
      supersetGroup: 'superset-1',
      sets: Array.from({ length: rounds }, (_, r) => ({
        id: `incline-set-${r + 1}`,
        weight: null,
        reps: null,
        completed: false,
      })),
    },
    {
      id: 'row',
      sessionId: 'ex-row',
      name: 'Seated row',
      category: 'STRENGTH',
      equipment: 'CABLE',
      primaryMuscles: ['middle_back'],
      secondaryMuscles: [],
      instructions: [],
      level: 'INTERMEDIATE',
      supersetGroup: 'superset-1',
      sets: Array.from({ length: rounds }, (_, r) => ({
        id: `row-set-${r + 1}`,
        weight: null,
        reps: null,
        completed: false,
      })),
    },
  ]
}

const getText = (root) =>
  root
    .findAllByType('UiText')
    .map((node) => React.Children.toArray(node.props.children).join(''))
    .join('\n')

test('shows exercise names with A1/A2 markers, selectable rounds, Set/Last/kg/Reps/Done columns, and tapping Last fills only that exercise and round without completing it', async () => {
  const startTime = '2026-12-23T10:00:00Z'
  const workoutRecords = [
    {
      id: 'rec-prev',
      workoutId: 'w1',
      workoutTitle: 'Upper body',
      createdAt: '2026-12-20T10:00:00Z',
      startTime: '2026-12-20T10:00:00Z',
      exerciseRecords: [
        {
          exerciseId: 'incline',
          exerciseName: 'Incline dumbbell press',
          occurrence: 0,
          warmupSetIndices: [],
          weight: [20, 22.5], // only 2 rounds of history -> round 3 missing
          reps: [10, 8],
        },
        // 'row' intentionally missing from history to verify missing history handling
      ],
    },
  ]
  const prevMap = previousByExercise(workoutRecords, startTime)
  const prevIncline = prevMap.get('incline')?.get(0)
  const prevRow = prevMap.get('row')?.get(0)

  let exercises = makeSupersetExercises(3)
  const onUpdateSet = jest.fn((exerciseId, setId, values) => {
    exercises = exercises.map((ex) =>
      ex.sessionId === exerciseId
        ? {
            ...ex,
            sets: ex.sets.map((s) => (s.id === setId ? { ...s, ...values } : s)),
          }
        : ex
    )
  })
  const onToggleSetComplete = jest.fn()
  const onStartRestTimer = jest.fn()
  const onSkipRestTimer = jest.fn()

  const renderElement = () =>
    React.createElement(WorkoutSessionSuperset, {
      letter: 'A',
      label: 'Superset A',
      groupId: 'superset-1',
      exercises: [exercises[0], exercises[1]],
      previousExercises: [prevIncline, prevRow],
      activeTimer: null,
      onUpdateSet,
      onToggleSetComplete,
      onStartRestTimer,
      onSkipRestTimer,
    })

  let renderer
  await act(async () => {
    renderer = create(renderElement())
  })

  // Verify exercise names above table, A1/A2 markers, columns, and rounds
  const namesNode = renderer.root.findByProps({ testID: 'superset-exercise-names' })
  expect(getText(namesNode)).toContain('A1')
  expect(getText(namesNode)).toContain('Incline dumbbell press')
  expect(getText(namesNode)).toContain('A2')
  expect(getText(namesNode)).toContain('Seated row')

  const headerNode = renderer.root.findByProps({ testID: 'superset-table-header' })
  expect(getText(headerNode).split('\n')).toEqual(['Set', 'Last', 'kg', 'Reps', 'Done'])

  const tabsNode = renderer.root.findByProps({ testID: 'superset-round-tabs' })
  expect(getText(tabsNode)).toContain('Round 1')
  expect(getText(tabsNode)).toContain('Round 2')
  expect(getText(tabsNode)).toContain('Round 3')

  // Row A1 has real history (20 × 10); Row A2 has missing history ('—', non-tappable)
  const rowA1 = renderer.root.findByProps({ testID: 'superset-row-A1' })
  const rowA2 = renderer.root.findByProps({ testID: 'superset-row-A2' })
  expect(getText(rowA1)).toContain('20 × 10')
  expect(getText(rowA2)).toContain('—')
  expect(
    rowA2
      .findAllByType('Button')
      .filter((btn) => btn.props.accessibilityLabel?.startsWith('Fill Seated row'))
  ).toHaveLength(0)

  // Tap Last on A1 Round 1 -> fills ONLY A1 round 1, leaves other rounds and A2 untouched, does NOT complete
  const lastButton = renderer.root.findByProps({
    accessibilityLabel: 'Fill Incline dumbbell press round 1 with 20 kilograms for 10 reps',
  })
  await act(async () => {
    lastButton.props.onPress()
    renderer.update(renderElement())
  })
  expect(onUpdateSet).toHaveBeenCalledTimes(1)
  expect(onUpdateSet).toHaveBeenCalledWith('ex-incline', 'incline-set-1', {
    weight: 20,
    reps: 10,
  })
  expect(onToggleSetComplete).not.toHaveBeenCalled()
  expect(exercises[0].sets[0]).toMatchObject({ weight: 20, reps: 10, completed: false })
  expect(exercises[0].sets[1]).toMatchObject({ weight: null, reps: null, completed: false })
  expect(exercises[0].sets[2]).toMatchObject({ weight: null, reps: null, completed: false })
  expect(exercises[1].sets[0]).toMatchObject({ weight: null, reps: null, completed: false })

  // Select Round 2 -> shows Round 2 history (22.5 × 8)
  await act(async () => {
    renderer.root.findByProps({ accessibilityLabel: 'Round 2' }).props.onPress()
  })
  expect(getText(renderer.root.findByProps({ testID: 'superset-row-A1' }))).toContain('22.5 × 8')

  // Select Round 3 -> beyond prior session's 2 sets -> shows missing history ('—')
  await act(async () => {
    renderer.root.findByProps({ accessibilityLabel: 'Round 3' }).props.onPress()
  })
  const rowA1Round3 = renderer.root.findByProps({ testID: 'superset-row-A1' })
  expect(getText(rowA1Round3)).toContain('—')
  expect(
    rowA1Round3
      .findAllByType('Button')
      .filter((btn) => btn.props.accessibilityLabel?.startsWith('Fill '))
  ).toHaveLength(0)

  await act(async () => renderer.unmount())
})

test('checkmarks log sets separately, trigger rest and advance only after both lifts finish, and support review/undo', async () => {
  let exercises = makeSupersetExercises(2)
  exercises[0].sets[0] = { ...exercises[0].sets[0], weight: 20, reps: 10 }
  exercises[1].sets[0] = { ...exercises[1].sets[0], weight: 45, reps: 10 }
  exercises[0].sets[1] = { ...exercises[0].sets[1], weight: 20, reps: 10 }
  exercises[1].sets[1] = { ...exercises[1].sets[1], weight: 45, reps: 10 }

  let activeTimer = null
  const onStartRestTimer = jest.fn((setId) => {
    activeTimer = setId
  })
  const onSkipRestTimer = jest.fn(() => {
    activeTimer = null
  })
  const onToggleSetComplete = jest.fn((exerciseId, setId) => {
    exercises = exercises.map((ex) =>
      ex.sessionId === exerciseId
        ? {
            ...ex,
            sets: ex.sets.map((s) => (s.id === setId ? { ...s, completed: !s.completed } : s)),
          }
        : ex
    )
    if (activeTimer === setId) onSkipRestTimer()
  })

  const renderElement = () =>
    React.createElement(WorkoutSessionSuperset, {
      letter: 'A',
      label: 'Superset A',
      groupId: 'superset-1',
      exercises: [exercises[0], exercises[1]],
      previousExercises: [undefined, undefined],
      activeTimer,
      onUpdateSet: jest.fn(),
      onToggleSetComplete,
      onStartRestTimer,
      onSkipRestTimer,
    })

  let renderer
  await act(async () => {
    renderer = create(renderElement())
  })

  // Step 1: Check A1 in Round 1 -> logs A1 only, NO rest timer, stays on Round 1
  await act(async () => {
    renderer.root
      .findByProps({ accessibilityLabel: 'Complete Incline dumbbell press round 1' })
      .props.onPress()
    renderer.update(renderElement())
  })
  expect(exercises[0].sets[0].completed).toBe(true)
  expect(exercises[1].sets[0].completed).toBe(false)
  expect(onStartRestTimer).not.toHaveBeenCalled()
  expect(getText(renderer.root)).toContain('Round 1 of 2')

  // Step 2: Check A2 in Round 1 -> logs A2, triggers rest timer, and advances to Round 2
  await act(async () => {
    renderer.root.findByProps({ accessibilityLabel: 'Complete Seated row round 1' }).props.onPress()
    renderer.update(renderElement())
  })
  expect(exercises[1].sets[0].completed).toBe(true)
  expect(onStartRestTimer).toHaveBeenCalledTimes(1)
  expect(onStartRestTimer).toHaveBeenCalledWith('row-set-1')
  expect(getText(renderer.root)).toContain('Round 2 of 2')
  expect(renderer.root.findByProps({ accessibilityLabel: 'Round 1, complete' })).toBeTruthy()

  // Step 3: Tap Round 1 to review, then undo A1 -> unchecks A1 and clears rest timer owned by Round 1
  await act(async () => {
    renderer.root.findByProps({ accessibilityLabel: 'Round 1, complete' }).props.onPress()
  })
  expect(getText(renderer.root)).toContain('Round 1 of 2')
  await act(async () => {
    renderer.root
      .findByProps({ accessibilityLabel: 'Undo Incline dumbbell press round 1' })
      .props.onPress()
    renderer.update(renderElement())
  })
  expect(exercises[0].sets[0].completed).toBe(false)
  expect(exercises[1].sets[0].completed).toBe(true)
  expect(onSkipRestTimer).toHaveBeenCalledTimes(1)

  // Step 4: Re-check A1 -> both complete again -> triggers rest and advances to Round 2
  await act(async () => {
    renderer.root
      .findByProps({ accessibilityLabel: 'Complete Incline dumbbell press round 1' })
      .props.onPress()
    renderer.update(renderElement())
  })
  expect(onStartRestTimer).toHaveBeenCalledTimes(2)
  expect(getText(renderer.root)).toContain('Round 2 of 2')

  // Step 5: Finish Round 2 -> shows Complete
  await act(async () => {
    renderer.root
      .findByProps({ accessibilityLabel: 'Complete Incline dumbbell press round 2' })
      .props.onPress()
    renderer.update(renderElement())
  })
  expect(onStartRestTimer).toHaveBeenCalledTimes(2)
  await act(async () => {
    renderer.root.findByProps({ accessibilityLabel: 'Complete Seated row round 2' }).props.onPress()
    renderer.update(renderElement())
  })
  expect(onStartRestTimer).toHaveBeenCalledTimes(3)
  expect(getText(renderer.root)).toContain('Complete')

  await act(async () => renderer.unmount())
})

test('live session superset round adjustments persist across rehydration and record completed sets for future Last history', async () => {
  const recordWorkout = jest.fn(async (req, title) => ({
    kind: 'local',
    workoutRecord: {
      id: 'rec-saved',
      workoutId: req.workoutId,
      workoutTitle: title,
      createdAt: '2026-12-23T11:00:00Z',
      startTime: '2026-12-23T10:00:00Z',
      exerciseRecords: req.exerciseRecords,
    },
  }))
  getDatabase.mockResolvedValue({})
  WorkoutRepository.mockImplementation(() => ({ recordWorkout }))

  const store = useRunningWorkoutStore.getState()
  store.startWorkout({
    id: 'w-superset',
    name: 'Upper body',
    exercises: [
      {
        id: 'incline',
        sessionId: 'w-ex-0',
        name: 'Incline dumbbell press',
        category: 'STRENGTH',
        supersetGroup: 'superset-1',
        sets: 2,
        reps: 10,
        sessionSets: [],
      },
      {
        id: 'row',
        sessionId: 'w-ex-1',
        name: 'Seated row',
        category: 'STRENGTH',
        supersetGroup: 'superset-1',
        sets: 2,
        reps: 10,
        sessionSets: [],
      },
    ],
  })

  // Add a 3rd round in live session -> both exercises gain a set
  store.addSupersetRound('superset-1')
  await flushRunningWorkoutPersistence()
  expect(useRunningWorkoutStore.getState().runningWorkout.exercises[0].sessionSets).toHaveLength(3)
  expect(useRunningWorkoutStore.getState().runningWorkout.exercises[1].sessionSets).toHaveLength(3)

  // Rehydrate from AsyncStorage -> superset grouping and 3 rounds survive
  await useRunningWorkoutStore.persist.rehydrate()
  const restored = useRunningWorkoutStore.getState().runningWorkout
  expect(restored.exercises[0].supersetGroup).toBe('superset-1')
  expect(restored.exercises[1].supersetGroup).toBe('superset-1')
  expect(restored.exercises[0].sessionSets).toHaveLength(3)
  expect(restored.exercises[1].sessionSets).toHaveLength(3)

  // Remove back down to 2 rounds (and never below 1)
  useRunningWorkoutStore.getState().removeSupersetRound('superset-1')
  expect(useRunningWorkoutStore.getState().runningWorkout.exercises[0].sessionSets).toHaveLength(2)
  expect(useRunningWorkoutStore.getState().runningWorkout.exercises[1].sessionSets).toHaveLength(2)

  // Log Round 1 for both lifts and finish workout
  const ex0 = useRunningWorkoutStore.getState().runningWorkout.exercises[0]
  const ex1 = useRunningWorkoutStore.getState().runningWorkout.exercises[1]
  useRunningWorkoutStore.getState().updateExerciseSet(ex0.sessionId, ex0.sessionSets[0].id, 10, 20)
  useRunningWorkoutStore.getState().completeSet(ex0.sessionId, ex0.sessionSets[0].id)
  useRunningWorkoutStore.getState().updateExerciseSet(ex1.sessionId, ex1.sessionSets[0].id, 12, 45)
  useRunningWorkoutStore.getState().completeSet(ex1.sessionId, ex1.sessionSets[0].id)

  const saved = await useRunningWorkoutStore.getState().stopWorkout()
  expect(recordWorkout).toHaveBeenCalledTimes(1)
  expect(saved.workoutRecord.exerciseRecords).toEqual([
    expect.objectContaining({
      exerciseId: 'incline',
      superset: { letter: 'A', position: 1, rounds: [1] },
      occurrence: 0,
      warmupSetIndices: [],
      weight: [20],
      reps: [10],
    }),
    expect.objectContaining({
      exerciseId: 'row',
      superset: { letter: 'A', position: 2, rounds: [1] },
      occurrence: 0,
      warmupSetIndices: [],
      weight: [45],
      reps: [12],
    }),
  ])

  // Verify the persisted record feeds previousByExercise cleanly on a future session
  const futurePrev = previousByExercise([saved.workoutRecord], '2026-12-25T10:00:00Z')
  expect(futurePrev.get('incline')?.get(0)).toMatchObject({ weight: [20], reps: [10] })
  expect(futurePrev.get('row')?.get(0)).toMatchObject({ weight: [45], reps: [12] })
})

test('rest timer next-step text advances round-by-round within a superset', () => {
  const exercises = makeSupersetExercises(2)
  exercises[0].sets[0].completed = true
  exercises[1].sets[0].completed = true

  expect(getRestTimerNextStepText(exercises, 'row-set-1')).toBe(
    'Next · Incline dumbbell press, round 2'
  )
})

test('incomplete set values do not start rest or advance the round when checkmark is tapped', async () => {
  const exercises = makeSupersetExercises(2)
  // A1 is already completed, A2 has blank weight/reps
  exercises[0].sets[0] = { ...exercises[0].sets[0], weight: 20, reps: 10, completed: true }
  const onStartRestTimer = jest.fn()
  const onToggleSetComplete = jest.fn()

  let renderer
  await act(async () => {
    renderer = create(
      React.createElement(WorkoutSessionSuperset, {
        letter: 'A',
        label: 'Superset A',
        groupId: 'superset-1',
        exercises: [exercises[0], exercises[1]],
        previousExercises: [undefined, undefined],
        activeTimer: null,
        onUpdateSet: jest.fn(),
        onToggleSetComplete,
        onStartRestTimer,
        onSkipRestTimer: jest.fn(),
      })
    )
  })

  await act(async () => {
    renderer.root.findByProps({ accessibilityLabel: 'Complete Seated row round 1' }).props.onPress()
  })
  expect(onToggleSetComplete).toHaveBeenCalledWith('ex-row', 'row-set-1')
  expect(onStartRestTimer).not.toHaveBeenCalled()
  expect(getText(renderer.root)).toContain('Round 1 of 2')
  await act(async () => renderer.unmount())
})
