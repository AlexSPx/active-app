jest.mock('../../features/settings/stores/settingsStore', () => ({
  useSettingsStore: (select) => select({ bodyWeightUnit: 'kg' }),
}))
jest.mock('../../components/ui/useCadenceColors', () => ({
  useCadenceColors: () => ({ accent: '#6549a9' }),
}))
jest.mock('../../components/ui/Controls', () => ({ Button: 'Button', UiText: 'UiText' }))
jest.mock('../../components/ui/SwipeToDeleteRow', () => ({
  SwipeToDeleteRow: 'SwipeToDeleteRow',
}))
jest.mock('../../components/ui/WorkoutSetFields', () => ({
  StrengthTargetInput: 'StrengthTargetInput',
  DurationTargetInput: 'DurationTargetInput',
}))
jest.mock('../../components/ui/CadenceOverlay', () => ({
  CadenceOverlay: ({ open, children }) => (open ? children : null),
}))
jest.mock('../../components/ui/AddStrengthSetButton', () => ({
  AddStrengthSetButton: 'AddStrengthSetButton',
}))
jest.mock('../../components/ui/icons', () => ({
  Dumbbell: 'Dumbbell',
  Timer: 'Timer',
  ArrowDown: 'ArrowDown',
  ArrowUp: 'ArrowUp',
  MoreHorizontal: 'MoreHorizontal',
  Trash2: 'Trash2',
}))

const React = require('react')
const { act, create } = require('react-test-renderer')
const ExerciseEditor = require('../../features/exercises/components/ExerciseEditor').default
const { WorkoutExerciseCard } = require('../../components/ui/WorkoutExerciseCard')

beforeAll(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true
})

test('guided strength inputs start expanded, with independent exercise and set deletion', async () => {
  const removeExercise = jest.fn()
  const removeSet = jest.fn()
  const updateSets = jest.fn()
  const moveExercise = jest.fn()
  let renderer
  await act(async () => {
    renderer = create(
      React.createElement(ExerciseEditor, {
        compact: true,
        exercise: {
          id: 'squat',
          name: 'Barbell Squat',
          category: 'STRENGTH',
          primaryMuscles: ['Quads'],
          sets: [
            { weight: 55, reps: 6 },
            { weight: 60, reps: 5 },
          ],
        },
        onRemove: removeExercise,
        onRemoveSet: removeSet,
        onUpdateSets: updateSets,
        onAddSet: jest.fn(),
        onMove: moveExercise,
        canMoveDown: true,
      })
    )
  })
  const title = () =>
    renderer.root.findAllByProps({ accessibilityLabel: 'Barbell Squat, hide sets' })[0]
  expect(title().props.accessibilityState.expanded).toBe(true)
  expect(title().props.accessibilityActions).toEqual([{ name: 'delete', label: 'Remove exercise' }])
  const inputs = renderer.root.findAllByType('StrengthTargetInput')
  expect(inputs.map((node) => node.props.value)).toEqual([55, 6, 60, 5])
  await act(async () => inputs[1].props.onChange(7))
  expect(updateSets).toHaveBeenLastCalledWith('squat', [
    { weight: 55, reps: 7 },
    { weight: 60, reps: 5 },
  ])

  const handlers = renderer.root.findAllByType('SwipeToDeleteRow')
  const header = handlers.find((node) => node.props.presentation === 'exerciseHeader')
  const setRows = handlers.filter((node) => !node.props.presentation)
  expect(setRows).toHaveLength(2)
  expect(header.findAllByType('StrengthTargetInput')).toHaveLength(0)
  await act(async () => setRows[0].props.onDelete())
  expect(removeSet).toHaveBeenCalledWith('squat', 0)
  expect(removeExercise).not.toHaveBeenCalled()
  await act(async () => header.props.onDelete())
  await act(async () =>
    title().props.onAccessibilityAction({ nativeEvent: { actionName: 'delete' } })
  )
  expect(removeExercise).toHaveBeenCalledTimes(2)
  const menu = () =>
    renderer.root
      .findAllByType('Button')
      .find((node) => node.props.accessibilityLabel === 'Actions for Barbell Squat')
  await act(async () => menu().props.onPress())
  await act(async () =>
    renderer.root
      .findAllByType('Button')
      .find((node) => node.props.accessibilityLabel === 'Move Barbell Squat later')
      .props.onPress()
  )
  expect(moveExercise).toHaveBeenCalledWith(1)
  await act(async () => menu().props.onPress())
  await act(async () =>
    renderer.root
      .findAllByType('Button')
      .find((node) => node.props.accessibilityLabel === 'Remove Barbell Squat from workout')
      .props.onPress()
  )
  expect(removeExercise).toHaveBeenCalledTimes(3)
  await act(async () => renderer.unmount())
})

test('logger card exposes its own slots without collapse or exercise deletion', async () => {
  let renderer
  await act(async () => {
    renderer = create(
      React.createElement(
        WorkoutExerciseCard,
        {
          variant: 'logger',
          title: 'Barbell Squat',
          summary: 'Quads · Barbell',
          actions: React.createElement('Demo'),
        },
        React.createElement('SetRows')
      )
    )
  })
  expect(renderer.root.findAllByType('Demo')).toHaveLength(1)
  expect(renderer.root.findAllByType('SetRows')).toHaveLength(1)
  expect(renderer.root.findAllByType('SwipeToDeleteRow')).toHaveLength(0)
  expect(renderer.root.findAllByProps({ accessibilityRole: 'header' })[0].children).toContain(
    'Barbell Squat'
  )
  await act(async () => renderer.unmount())
})
