jest.mock('../../features/settings/stores/settingsStore', () => ({
  useSettingsStore: (select) => select({ bodyWeightUnit: 'kg' }),
}))
jest.mock('../../components/ui/useCadenceColors', () => ({
  useCadenceColors: () => ({ accent: '#6549a9', foreground: '#2d2235', muted: '#76627e' }),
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
  ArrowDown: 'ArrowDown',
  ArrowUp: 'ArrowUp',
  Check: 'Check',
  ChevronDown: 'ChevronDown',
  Dumbbell: 'Dumbbell',
  Flame: 'Flame',
  MoreHorizontal: 'MoreHorizontal',
  Repeat: 'Repeat',
  Repeat2: 'Repeat2',
  Trash2: 'Trash2',
  X: 'X',
}))

const React = require('react')
const { act, create } = require('react-test-renderer')
const ExerciseEditor = require('../../features/exercises/components/ExerciseEditor').default

beforeAll(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true
})

test('strength editor uses compact session-style rows with independent exercise/set deletion and planning actions', async () => {
  const removeExercise = jest.fn()
  const removeSet = jest.fn()
  const updateSets = jest.fn()
  const moveExercise = jest.fn()
  let renderer
  await act(async () => {
    renderer = create(
      React.createElement(ExerciseEditor, {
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

  // Planning grid shows Set / kg / Reps without session-only Last, RIR, or Done columns
  const textContent = () =>
    renderer.root
      .findAllByType('UiText')
      .map((node) => React.Children.toArray(node.props.children).join(''))
  expect(textContent()).toEqual(expect.arrayContaining(['Set', 'kg', 'Reps']))
  expect(textContent()).not.toContain('Last')
  expect(textContent()).not.toContain('Done')
  expect(textContent()).not.toContain('RIR')

  const inputs = renderer.root.findAllByType('StrengthTargetInput')
  expect(inputs.map((node) => node.props.value)).toEqual([55, 6, 60, 5])
  await act(async () => inputs[1].props.onChange(7))
  expect(updateSets).toHaveBeenLastCalledWith('squat', [
    { weight: 55, reps: 7 },
    { weight: 60, reps: 5 },
  ])

  // Collapsing shows the compact set-count badge matching the live session row
  await act(async () => title().props.onPress())
  const collapsedTitle = () =>
    renderer.root.findAllByProps({ accessibilityLabel: 'Barbell Squat, edit sets' })[0]
  expect(collapsedTitle().props.accessibilityState.expanded).toBe(false)
  expect(textContent()).toContain('2 sets')
  await act(async () => collapsedTitle().props.onPress())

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

  // Tapping the set number opens Set options to switch set type (matching session)
  await act(async () =>
    renderer.root
      .findAllByProps({ accessibilityLabel: 'Working set 1, change set type' })[0]
      .props.onPress()
  )
  await act(async () =>
    renderer.root.findAllByProps({ accessibilityLabel: 'Warm-up' })[0].props.onPress()
  )
  expect(updateSets).toHaveBeenLastCalledWith('squat', [
    { weight: 55, reps: 6, setType: 'warmup' },
    { weight: 60, reps: 5 },
  ])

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

test('strength editor renders warmup W badge, AMRAP chip, and session-style drop-set rows', async () => {
  const updateSets = jest.fn()
  let renderer
  await act(async () => {
    renderer = create(
      React.createElement(ExerciseEditor, {
        exercise: {
          id: 'bench',
          name: 'Bench Press',
          category: 'STRENGTH',
          primaryMuscles: ['chest'],
          sets: [
            { weight: 40, reps: 10, setType: 'warmup' },
            { weight: 80, reps: 6, dropEfforts: [{ weight: 60, reps: 8 }] },
            { weight: 70, reps: null, amrap: true },
          ],
        },
        onUpdateSets: updateSets,
        onAddSet: jest.fn(),
        onRemoveSet: jest.fn(),
      })
    )
  })

  const texts = renderer.root
    .findAllByType('UiText')
    .map((node) => React.Children.toArray(node.props.children).join(''))
  expect(texts).toEqual(
    expect.arrayContaining([
      'W',
      '1',
      '↳ 1',
      '2',
      'AMRAP',
      'W · Warm-up',
      'AMRAP · As many reps as possible',
    ])
  )
  expect(texts).not.toContain('Start')
  expect(texts).not.toContain('Warm-up')
  expect(renderer.root.findByType('AddStrengthSetButton').props.compact).toBe(true)

  await act(async () => renderer.unmount())
})
