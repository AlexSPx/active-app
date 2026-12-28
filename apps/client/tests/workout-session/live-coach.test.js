jest.mock('../../services/notificationService', () => ({ cancelRestNotification: jest.fn() }))
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
)
jest.mock('../../lib/db/connection', () => ({ getDatabase: jest.fn() }))
jest.mock('../../lib/repositories/WorkoutRepository', () => ({ WorkoutRepository: jest.fn() }))
jest.mock('../../utils/haptics', () => ({ haptics: { success: jest.fn(), error: jest.fn() } }))
jest.mock('../../components/ui/Controls', () => ({ Button: 'Button', UiText: 'Text' }))
jest.mock('../../components/ui/CadenceOverlay', () => ({
  CadenceOverlay: ({ children }) => children,
}))
jest.mock('../../features/settings/stores/settingsStore', () => ({
  useSettingsStore: (selector) => selector({ bodyWeightUnit: 'kg' }),
}))
const React = require('react')
const { act, create } = require('react-test-renderer')
const { getProfileScope } = require('../../lib/profileScope')
const LiveWorkoutCoach = require('../../features/coach/components/LiveWorkoutCoach').default
const {
  useRunningWorkoutStore: store,
  flushRunningWorkoutPersistence,
} = require('../../features/workout-session/stores/runningWorkoutStore')
const exercises = [
  {
    sessionId: 'bench',
    id: 'local:exercise:Barbell_Bench_Press_-_Medium_Grip',
    name: 'Bench',
    category: 'STRENGTH',
    sessionSets: [
      { id: 'one', weight: 40, reps: 8, completed: true },
      { id: 'two', weight: null, reps: null, completed: false },
    ],
  },
]
beforeEach(() => {
  store.setState({
    runningWorkout: { id: 'session', exercises, startTime: new Date().toISOString() },
    isRecording: false,
  })
})

it('requires approval while allowing the rest timer to change', async () => {
  let tree
  const open = async () =>
    act(async () => {
      tree = create(React.createElement(LiveWorkoutCoach, { onClose: () => tree.unmount() }))
    })
  const press = async (label) =>
    act(async () => {
      tree.root.findByProps({ accessibilityLabel: label }).props.onPress()
    })
  await open()
  await press('Show technique')
  expect(JSON.stringify(tree.toJSON())).toContain('Lie back on a flat bench')
  await press('Back to suggestions')
  await press('Last set felt easy')
  expect(JSON.stringify(tree.toJSON())).toContain('40 kg × 9 reps')
  await press('Close Coach')
  expect(store.getState().runningWorkout.exercises).toBe(exercises)
  await open()
  await press('I missed my target')
  const rest = { setId: 'one', deadlineMs: Date.now() + 60000, durationSeconds: 60 }
  act(() => store.getState().setRest(rest))
  await press('Apply to this workout only')
  const workout = store.getState().runningWorkout
  expect(workout.rest).toEqual(rest)
  expect(workout.exercises[0].sessionSets[0]).toBe(exercises[0].sessionSets[0])
  expect(workout.exercises[0].sessionSets[1]).toMatchObject({
    weight: 40,
    reps: 7,
    completed: false,
  })
  act(() => tree.unmount())
  await flushRunningWorkoutPersistence()
  await store.persist.rehydrate()
  expect(store.getState().runningWorkout.exercises).toEqual(workout.exercises)
})

it('rejects stale previews, another profile and edits during recording', () => {
  const scope = getProfileScope()
  const apply = store.getState().applyCoachSuggestion
  const updated = [{ ...exercises[0], sessionSets: [exercises[0].sessionSets[0]] }]
  expect(apply(scope, exercises, [{ ...exercises[0], sessionSets: [] }])).toBe(false)
  expect(apply({ ...scope, generation: scope.generation + 1 }, exercises, updated)).toBe(false)
  store.setState({ isRecording: true })
  expect(apply(scope, exercises, updated)).toBe(false)
  store.setState({ isRecording: false })
  store.getState().updateExerciseSet('bench', 'two', 5, 35)
  expect(apply(scope, exercises, updated)).toBe(false)
  expect(store.getState().runningWorkout.exercises[0].sessionSets[1].weight).toBe(35)
})
