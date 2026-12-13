jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
)
jest.mock('../../lib/db/connection', () => ({ getDatabase: jest.fn() }))
jest.mock('../../lib/repositories/WorkoutRepository', () => ({ WorkoutRepository: jest.fn() }))
jest.mock('../../lib/sync', () => ({
  syncEngine: { resolveId: jest.fn((_table, id) => id) },
}))
jest.mock('../../utils/haptics', () => ({ haptics: { success: jest.fn(), error: jest.fn() } }))
jest.mock('react-native', () => ({
  AppState: { addEventListener: jest.fn(() => ({ remove: jest.fn() })) },
  View: 'View',
  Vibration: { vibrate: jest.fn() },
}))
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
    expect(screen.root.findByProps({ textRole: 'screenTitle' }).children).toEqual(['0:50'])
    const change = AppState.addEventListener.mock.calls.at(-1)[1]
    act(() => change('background'))
    now.mockReturnValue(165000)
    act(() => change('active'))
    expect(screen.root.findByProps({ textRole: 'screenTitle' }).children).toEqual(['0:10'])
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
