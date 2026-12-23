jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
)
jest.mock('../../lib/db/connection', () => ({ getDatabase: jest.fn() }))
jest.mock('../../lib/repositories/WorkoutRepository', () => ({ WorkoutRepository: jest.fn() }))
jest.mock('../../lib/sync', () => ({
  syncEngine: { resolveId: jest.fn((_table, id) => id) },
}))
jest.mock('../../utils/haptics', () => ({
  haptics: { success: jest.fn(), error: jest.fn(), light: jest.fn(), selection: jest.fn() },
}))
jest.mock('react-native', () => ({
  AppState: { addEventListener: jest.fn(() => ({ remove: jest.fn() })) },
  View: 'View',
  Pressable: 'Pressable',
  Vibration: { vibrate: jest.fn() },
}))
jest.mock('react-native-reanimated', () => {
  const chain = () => {
    const builder = {
      duration: () => builder,
      delay: () => builder,
    }
    return builder
  }
  return {
    __esModule: true,
    default: { View: 'View' },
    Easing: { linear: (value) => value },
    FadeIn: chain(),
    FadeInDown: chain(),
    FadeOut: chain(),
    FadeOutDown: chain(),
    LinearTransition: chain(),
    useAnimatedStyle: (callback) => callback(),
    useReducedMotion: jest.fn(() => false),
    useSharedValue: (value) => require('react').useRef({ value }).current,
    withRepeat: (value) => value,
    withSequence: (...values) => values.at(-1),
    withTiming: (value) => value,
  }
})
jest.mock('../../components/ui/Controls', () => ({ Button: 'Button', UiText: 'UiText' }))
jest.mock('../../features/settings', () => ({
  useSettingsStore: (selector) => selector({ restTimerEnabled: true, restTimerDefaultSeconds: 60 }),
}))
jest.mock('../../services/notificationService', () => ({
  scheduleRestNotification: jest.fn(async () => {}),
  cancelRestNotification: jest.fn(async () => {}),
}))
jest.mock('../../lib/queryClient', () => ({ queryClient: { invalidateQueries: jest.fn() } }))
jest.mock('../../lib/hooks/useProfileQueryKeys', () => ({
  useProfileQueryKeys: () => ({ records: { all: [] } }),
}))

const React = require('react')
const { create, act } = require('react-test-renderer')
const { AppState } = require('react-native')
const { useWorkoutSession } = require('../../features/workout-session/hooks/useWorkoutSession')
const { RestTimerOverlay } = require('../../features/workout-session/components/RestTimerOverlay')
const {
  useRunningWorkoutStore: store,
} = require('../../features/workout-session/stores/runningWorkoutStore')
const { WorkoutRepository } = require('../../lib/repositories/WorkoutRepository')

test('rest follows the clock across navigation, lock, failed finish and restart', async () => {
  let session
  function Screen() {
    session = useWorkoutSession()
    return React.createElement(RestTimerOverlay, {
      active: !!session.activeTimer,
      deadlineMs: session.restDeadlineMs,
      total: session.restTime,
      onFinish: session.finishRestTimer,
    })
  }
  let screen
  const now = jest.spyOn(Date, 'now').mockReturnValue(100000)
  const recordWorkout = jest
    .fn()
    .mockRejectedValueOnce(new Error('disk full'))
    .mockResolvedValueOnce({ kind: 'local', workoutRecord: { id: 'saved' } })
  WorkoutRepository.mockImplementation(() => ({ recordWorkout }))
  try {
    store.getState().startWorkout({
      id: 'legs',
      name: 'Legs',
      exercises: [{ id: 'squat', sessionId: 's', sets: 1 }],
    })
    store.getState().updateExerciseSet('s', 's-set-1', 8, 80)
    store.getState().completeSet('s', 's-set-1')
    act(() => {
      screen = create(React.createElement(Screen))
    })
    act(() => session.startRestTimer('s-set-1'))
    act(() => session.extendRestTimer())
    act(() => screen.unmount())
    now.mockReturnValue(125000)
    act(() => {
      screen = create(React.createElement(Screen))
    })
    expect(screen.root.findAllByProps({ accessibilityRole: 'progressbar' })).toHaveLength(0)
    const toggle = () =>
      screen.root
        .findAllByType('Pressable')
        .find((node) => node.props.accessibilityLabel?.startsWith('Rest '))
    expect(screen.root.findByProps({ accessibilityLabel: 'Skip rest timer' })).toBeTruthy()
    act(() => toggle().props.onPress())
    expect(
      screen.root.findByProps({ accessibilityRole: 'progressbar' }).props.accessibilityValue.now
    ).toBe(67)
    expect(
      screen.root.findByProps({ accessibilityLabel: 'Extend rest timer by 15 seconds' })
    ).toBeTruthy()
    expect(toggle().props.accessibilityLabel).toContain('0:50')
    act(() => toggle().props.onPress())
    expect(screen.root.findAllByProps({ accessibilityRole: 'progressbar' })).toHaveLength(0)
    const change = AppState.addEventListener.mock.calls.at(-1)[1]
    act(() => change('background'))
    now.mockReturnValue(165000)
    act(() => change('active'))
    expect(toggle().props.accessibilityLabel).toContain('0:10')
    jest.spyOn(console, 'error').mockImplementation(() => {})
    await act(async () => {
      await session.finishWorkout()
    })
    expect(store.getState().recordingError).toBe('disk full')
    act(() => screen.unmount())
    await store.persist.rehydrate()
    expect(store.getState().runningWorkout.rest.deadlineMs).toBe(175000)
    now.mockReturnValue(180000)
    act(() => {
      screen = create(React.createElement(Screen))
    })
    expect(session.activeTimer).toBeNull()
    await act(async () => {
      await session.finishWorkout()
    })
    expect(recordWorkout.mock.calls[1]).toEqual(recordWorkout.mock.calls[0])
    expect(recordWorkout.mock.calls[1][0].exerciseRecords[0].reps).toEqual([8])
    expect(store.getState().runningWorkout).toBeNull()
  } finally {
    act(() => screen?.unmount())
    jest.restoreAllMocks()
  }
})

jest.mock('expo-router', () => ({
  useSegments: () => mockSegments,
  useRouter: () => ({ push: mockPush }),
}))
jest.mock('../../components/ui/icons', () => ({
  Clock: 'Clock',
  Timer: 'Timer',
  ChevronDown: 'ChevronDown',
  ChevronRight: 'ChevronRight',
}))
jest.mock('../../components/ui/useCadenceColors', () => ({ useCadenceColors: () => ({}) }))
const Strip = require('../../features/workout-session/components/RunningWorkoutStrip').default
const mockPush = jest.fn()
let mockSegments

test.each(['stopWorkout', 'cancelWorkout'])(
  'one resume bar follows tabs and deep links until %s',
  async (end) => {
    jest.useFakeTimers()
    WorkoutRepository.mockImplementation(() => ({
      recordWorkout: async () => ({ kind: 'local', workoutRecord: { id: 'saved' } }),
    }))
    let view
    const visit = (...segments) => {
      mockSegments = segments
      const tree = React.createElement(
        React.Fragment,
        null,
        React.createElement(Strip),
        React.createElement(Strip, { placement: 'stack' })
      )
      act(() => {
        if (view) view.update(tree)
        else view = create(tree)
      })
    }
    const bar = () => view.root.findByType('Pressable')
    try {
      store.getState().startWorkout({
        id: 'legs',
        name: 'Legs',
        exercises: [
          { id: 'squat', name: 'Squat', sessionId: 's', sets: 1 },
          { id: 'lunge', name: 'Lunge', sessionId: 'l', sets: 1 },
        ],
      })
      store.getState().updateExerciseSet('s', 's-set-1', 8, 80)
      store.getState().completeSet('s', 's-set-1')
      store
        .getState()
        .setRest({ setId: 's-set-1', deadlineMs: Date.now() + 60000, durationSeconds: 60 })
      visit('(tabs)', 'index')
      expect(bar().props.accessibilityValue.text).toContain('Squat. 0:00 elapsed. Rest 1:00')
      act(() => jest.advanceTimersByTime(12000))
      visit('(tabs)', 'exercises')
      expect(bar().props.accessibilityValue.text).toContain('Rest 0:48')
      visit('workouts', 'session')
      expect(view.toJSON()).toBeNull()
      visit('settings', 'theme')
      expect(bar().props.accessibilityValue.text).toContain('Squat. 0:12 elapsed. Rest 0:48')
      act(() => bar().props.onPress())
      expect(mockPush).toHaveBeenCalledWith('/workouts/session')
      act(() => jest.advanceTimersByTime(48000))
      expect(bar().props.accessibilityValue.text).toContain('Lunge. 1:00 elapsed.')
      expect(bar().props.accessibilityValue.text).not.toContain('Rest')
      act(() =>
        store.getState().setRest({
          setId: 's-set-1',
          deadlineMs: Date.now() + 15000,
          durationSeconds: 15,
        })
      )
      expect(bar().props.accessibilityValue.text).toContain('Rest 0:15')
      await act(async () => {
        await store.getState()[end]()
      })
      expect(view.toJSON()).toBeNull()
      visit('(tabs)', 'index')
      expect(view.toJSON()).toBeNull()
    } finally {
      act(() => view?.unmount())
      jest.useRealTimers()
    }
  }
)

test('useWorkoutSession preserves referential stability for unchanged exercises and uses haptics on rest completion', () => {
  const { haptics } = require('../../utils/haptics')
  const { Vibration } = require('react-native')
  haptics.success.mockClear()
  Vibration.vibrate.mockClear()

  let session
  function Harness() {
    session = useWorkoutSession()
    return null
  }

  const now = jest.spyOn(Date, 'now').mockReturnValue(200000)
  let tree
  try {
    store.getState().startWorkout({
      id: 'upper',
      name: 'Upper',
      exercises: [
        { id: 'bench', name: 'Bench', sessionId: 'ex-1', category: 'STRENGTH', sets: 2 },
        { id: 'row', name: 'Row', sessionId: 'ex-2', category: 'STRENGTH', sets: 2 },
      ],
    })
    act(() => {
      tree = create(React.createElement(Harness))
    })

    const initialFirst = session.exercises[0]
    const initialSecond = session.exercises[1]

    act(() => {
      session.updateSet('ex-1', 'ex-1-set-1', { weight: 80, reps: 8 })
    })
    expect(session.exercises[0]).not.toBe(initialFirst)
    expect(session.exercises[1]).toBe(initialSecond)

    act(() => {
      session.toggleSetComplete('ex-1', 'ex-1-set-1')
    })
    const exercisesBeforeRest = session.exercises
    act(() => {
      session.startRestTimer('ex-1-set-1')
    })
    expect(session.exercises).toBe(exercisesBeforeRest)

    haptics.success.mockClear()
    now.mockReturnValue(261000)
    act(() => {
      session.finishRestTimer()
    })
    expect(haptics.success).toHaveBeenCalledTimes(1)
    expect(Vibration.vibrate).not.toHaveBeenCalled()
  } finally {
    act(() => tree?.unmount())
    store.getState().reset()
    now.mockRestore()
  }
})
