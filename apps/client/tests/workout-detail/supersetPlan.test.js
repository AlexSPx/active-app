jest.mock('../../features/settings/stores/settingsStore', () => ({
  useSettingsStore: (selector) =>
    selector({
      bodyWeightUnit: 'kg',
      restTimerEnabled: true,
      restTimerDefaultSeconds: 90,
    }),
}))
jest.mock('react-native', () => {
  const React = require('react')
  return {
    ...Object.fromEntries(
      ['View', 'Text', 'Pressable', 'ScrollView', 'TextInput', 'ActivityIndicator'].map((name) => [
        name,
        React.forwardRef((props, ref) =>
          React.createElement(name, { ...props, ref }, props.children)
        ),
      ])
    ),
    useWindowDimensions: () => ({ width: 390, height: 844, scale: 1, fontScale: 1 }),
  }
})
jest.mock('../../components/ui/icons', () => ({
  ChevronLeft: () => null,
  Dumbbell: () => null,
  Weight: () => null,
  Activity: () => null,
  BicepsFlexed: () => null,
  ChevronDown: () => null,
  ChevronRight: () => null,
  Repeat: () => null,
  Timer: () => null,
}))
jest.mock('uniwind', () => ({
  useCSSVariable: () => ['#faf7fc', '#2d2235', '#76627e', '#dcd0e4', '#624572', '#faf5fc'],
}))
jest.mock('react-native-body-highlighter', () => ({
  __esModule: true,
  default: (props) => require('react').createElement('Body', props),
}))
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ bottom: 24 }) }))
jest.mock('../../components/ui/StartWorkoutButton', () => ({
  StartWorkoutButton: (props) => require('react').createElement('Start', props),
}))
jest.mock('../../components/ui/LoadingSpinner', () => ({ LoadingSpinner: () => null }))
jest.mock('../../components/ui/ErrorDisplay', () => ({
  ErrorDisplay: (props) => require('react').createElement('Error', props),
}))

const React = require('react')
const { act, create } = require('react-test-renderer')
const { WorkoutDetailView } = require('../../features/workouts/components/WorkoutDetailView')

const allText = (view) =>
  view.root
    .findAllByType('Text')
    .map((node) => React.Children.toArray(node.props.children).join(''))
    .join('\n')

test('workout plan renders paired exercises as Superset A with A1/A2 markers, round count, rest hint, and expandable targets alongside regular exercises', () => {
  const exercises = [
    {
      exerciseId: 'bench',
      exerciseTitle: 'Bench press',
      category: 'STRENGTH',
      equipment: 'BARBELL',
      primaryMuscles: ['chest'],
      reps: [8, 8, 8, 8],
      weight: [60, 60, 60, 60],
    },
    {
      exerciseId: 'incline',
      exerciseTitle: 'Incline dumbbell press',
      category: 'STRENGTH',
      equipment: 'DUMBBELL',
      primaryMuscles: ['chest'],
      supersetGroup: 'superset-1',
      reps: [10, 10, 10],
      weight: [20, 20, 20],
    },
    {
      exerciseId: 'row',
      exerciseTitle: 'Seated row',
      category: 'STRENGTH',
      equipment: 'CABLE',
      primaryMuscles: ['middle_back'],
      supersetGroup: 'superset-1',
      reps: [10, 10, 10],
      weight: [45, 45, 45],
    },
  ]

  let view
  act(() => {
    view = create(
      React.createElement(WorkoutDetailView, {
        workout: {
          id: 'w1',
          title: 'Upper body',
          notes: null,
          createdAt: '2026-01-01',
          updatedAt: '2026-01-01',
          workoutTemplate: {
            id: 'w1',
            exercises,
            createdAt: '2026-01-01',
            updatedAt: '2026-01-01',
          },
        },
        exercises,
        loading: false,
        error: null,
        running: false,
        setsLabel: '10 sets',
        goBack: jest.fn(),
        editWorkout: jest.fn(),
        duplicateWorkout: jest.fn(),
        startWorkout: jest.fn(),
      })
    )
  })

  expect(
    view.root.findAllByType('View').filter((node) => node.props.testID === 'superset-plan-card-A')
  ).toHaveLength(1)
  const content = allText(view)
  expect(content).toContain('Superset A')
  expect(content).toContain('3 rounds')
  expect(content).toContain('A1')
  expect(content).toContain('A2')
  expect(content).toContain('Incline dumbbell press')
  expect(content).toContain('Seated row')
  expect(content).toContain('10 reps')
  expect(content).toContain('90s rest after each round')
  expect(content).toContain('Bench press')

  // Expanding A1 shows saved per-round targets
  const a1Row = view.root
    .findAllByType('Pressable')
    .find((node) => node.props.accessibilityLabel?.startsWith('A1 Incline dumbbell press'))
  expect(a1Row.props.accessibilityState.expanded).toBe(false)
  act(() => a1Row.props.onPress())
  expect(a1Row.props.accessibilityState.expanded).toBe(true)
  expect(allText(view)).toContain('Weight (kg)')
  expect(allText(view)).toContain('20')

  act(() => view.unmount())
})

test('regular workouts without supersets render no superset cards', () => {
  const exercises = [
    {
      exerciseId: 'bench',
      exerciseTitle: 'Bench press',
      category: 'STRENGTH',
      reps: [8, 8],
      weight: [60, 60],
    },
    {
      exerciseId: 'row',
      exerciseTitle: 'Seated row',
      category: 'STRENGTH',
      reps: [10, 10],
      weight: [45, 45],
    },
  ]

  let view
  act(() => {
    view = create(
      React.createElement(WorkoutDetailView, {
        workout: {
          id: 'w-regular',
          title: 'Regular upper',
          notes: null,
          createdAt: '2026-01-01',
          updatedAt: '2026-01-01',
          workoutTemplate: {
            id: 'w-regular',
            exercises,
            createdAt: '2026-01-01',
            updatedAt: '2026-01-01',
          },
        },
        exercises,
        loading: false,
        error: null,
        running: false,
        setsLabel: '4 sets',
        goBack: jest.fn(),
        editWorkout: jest.fn(),
        duplicateWorkout: jest.fn(),
        startWorkout: jest.fn(),
      })
    )
  })

  expect(
    view.root.findAllByType('View').filter((node) => node.props.testID?.startsWith('superset-'))
  ).toHaveLength(0)
  expect(allText(view)).toContain('Bench press')
  expect(allText(view)).toContain('Seated row')
  act(() => view.unmount())
})
