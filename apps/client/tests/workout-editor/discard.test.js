const mockReact = require('react')
const { act, create } = require('react-test-renderer')

const mockAlert = jest.fn()
const mockRouter = { back: jest.fn(), push: jest.fn(), replace: jest.fn() }
let mockOnPreventRemove
let mockPreventRemoveEnabled

jest.mock('react-native', () => ({
  Alert: { alert: mockAlert },
  BackHandler: { addEventListener: () => ({ remove: jest.fn() }) },
  Keyboard: { dismiss: jest.fn() },
  KeyboardAvoidingView: 'KeyboardAvoidingView',
  Platform: { OS: 'ios' },
  ScrollView: 'ScrollView',
  Pressable: 'Pressable',
  Text: 'Text',
  View: 'View',
}))
jest.mock('expo-router/react-navigation', () => ({
  useHeaderHeight: () => 0,
  usePreventRemove: (enabled, listener) => {
    mockPreventRemoveEnabled = enabled
    mockOnPreventRemove = listener
  },
}))
jest.mock('expo-router', () => ({
  Stack: { Screen: 'Screen' },
  useRouter: () => mockRouter,
  useFocusEffect: () => {},
}))
jest.mock('../../components/ui/Controls', () => ({
  Button: 'Button',
  Surface: 'Surface',
  TextField: 'TextField',
  UiText: 'UiText',
}))
jest.mock('../../features/workouts/components/WorkoutBannerArt', () => ({
  WorkoutBannerArt: 'WorkoutBannerArt',
  bannerColors: () => ({ paper: '#c9e8dc' }),
}))
jest.mock('../../components/ui/icons', () => ({
  Check: 'Check',
  ChevronLeft: 'ChevronLeft',
  ChevronRight: 'ChevronRight',
  Plus: 'Plus',
  Repeat: 'Repeat',
}))
jest.mock('../../components/ui/CadenceOverlay', () => ({
  CadenceOverlay: ({ children, open }) => (open ? children : null),
}))
jest.mock('../../components/ui/useCadenceColors', () => ({ useCadenceColors: () => ({}) }))
jest.mock('../../features/exercises', () => ({
  ExerciseEditor: 'ExerciseEditor',
  SupersetDraftCard: 'SupersetDraftCard',
}))
jest.mock('../../navigation/BackHeaderButton', () => ({ BackHeaderButton: 'BackHeaderButton' }))

const { WorkoutDraftEditor } = require('../../features/workouts/components/WorkoutDraftEditor')

beforeAll(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true
})

beforeEach(() => {
  jest.clearAllMocks()
})

test('explicit discard clears the draft and continues the blocked navigation action', async () => {
  const exercise = {
    id: 'squat',
    name: 'Squat',
    category: 'STRENGTH',
    primaryMuscles: [],
    sets: [{ weight: 60, reps: 8 }],
  }
  const clearExercises = jest.fn()
  let renderer
  await act(async () => {
    renderer = create(
      mockReact.createElement(WorkoutDraftEditor, {
        initialName: 'Old name',
        initialSignature: JSON.stringify([exercise]),
        exercises: [exercise],
        setExercises: jest.fn(),
        updateExerciseSets: jest.fn(),
        addSetToExercise: jest.fn(),
        removeSetFromExercise: jest.fn(),
        clearExercises,
        saving: false,
        error: null,
        onSave: jest.fn(),
      })
    )
  })

  expect(mockPreventRemoveEnabled).toBe(false)
  await act(async () => {
    renderer.update(
      mockReact.createElement(WorkoutDraftEditor, {
        initialName: 'Old name',
        initialSignature: JSON.stringify([exercise]),
        exercises: [exercise],
        setExercises: jest.fn(),
        updateExerciseSets: jest.fn(),
        addSetToExercise: jest.fn(),
        removeSetFromExercise: jest.fn(),
        clearExercises,
        saving: false,
        error: null,
        onSave: jest.fn(),
      })
    )
  })
  const nameField = renderer.root.findAllByType('TextField')[0]
  await act(async () => nameField.props.onChangeText('Changed name'))
  expect(mockPreventRemoveEnabled).toBe(true)

  const repeat = jest.fn()
  await act(async () => mockOnPreventRemove({ repeat }))
  expect(repeat).not.toHaveBeenCalled()
  const buttons = mockAlert.mock.calls[0][2]
  expect(buttons[0].text).toBe('Keep editing')
  expect(buttons[1].text).toBe('Discard workout')
  await act(async () => buttons[1].onPress())

  expect(clearExercises).toHaveBeenCalledTimes(1)
  expect(repeat).toHaveBeenCalledTimes(1)
  expect(mockPreventRemoveEnabled).toBe(false)
  await act(async () => renderer.unmount())
})

test('artwork behaves as a draft: named choices, dirty-state guard and save', async () => {
  const exercise = {
    id: 'squat',
    name: 'Squat',
    category: 'STRENGTH',
    primaryMuscles: [],
    sets: [{ weight: 60, reps: 8 }],
  }
  const onSave = jest.fn()
  let tree
  await act(async () => {
    tree = create(
      mockReact.createElement(WorkoutDraftEditor, {
        initialName: 'Leg day',
        initialNotes: 'Light',
        initialBanner: 'none',
        initialSignature: JSON.stringify([exercise]),
        exercises: [exercise],
        saving: false,
        error: null,
        onSave,
      })
    )
  })
  const option = (label) =>
    tree.root.findAllByType('Pressable').find((n) => n.props.accessibilityLabel === label)
  const open = async (label) => act(async () => option('Workout banner, ' + label).props.onPress())
  const button = (label) =>
    tree.root.findAllByType('Button').find((n) => n.props.children === label)
  await open('None')
  expect(option('No banner').props.accessibilityState.checked).toBe(true)
  expect(mockPreventRemoveEnabled).toBe(false)
  await act(async () => option('Kettlebell banner').props.onPress())
  expect(option('Workout banner, Kettlebell')).toBeDefined()
  expect(mockPreventRemoveEnabled).toBe(true)
  await open('Kettlebell')
  await act(async () => option('No banner').props.onPress())
  expect(mockPreventRemoveEnabled).toBe(false)
  await open('None')
  await act(async () => option('Plates banner').props.onPress())
  await act(async () => button('Next: Exercises').props.onPress())
  expect(tree.root.findAllByType('TextField')).toHaveLength(0)
  const header = tree.root.findByType('Screen').props.options.headerLeft()
  await act(async () => header.props.onPress())
  expect(tree.root.findAllByType('TextField')[0].props.value).toBe('Leg day')
  expect(option('Workout banner, Plates')).toBeDefined()
  await act(async () => button('Next: Exercises').props.onPress())
  await act(async () => button('Save workout').props.onPress())
  expect(onSave).toHaveBeenCalledWith('Leg day', 'Light', 'plates')
  await act(async () => tree.unmount())
})

test('edit mode uses the same guided flow as create, preserves prefilled data, supersets, and edit context', async () => {
  const bench = {
    id: 'bench',
    name: 'Bench press',
    category: 'STRENGTH',
    primaryMuscles: ['chest'],
    supersetGroup: 'superset-1',
    sets: [{ weight: 60, reps: 8 }],
  }
  const row = {
    id: 'row',
    name: 'Seated row',
    category: 'STRENGTH',
    primaryMuscles: ['back'],
    supersetGroup: 'superset-1',
    sets: [{ weight: 50, reps: 10 }],
  }
  const squat = {
    id: 'squat',
    name: 'Squat',
    category: 'STRENGTH',
    primaryMuscles: ['quads'],
    sets: [{ weight: 80, reps: 5 }],
  }
  const onSave = jest.fn()
  const setExercises = jest.fn()
  let tree
  await act(async () => {
    tree = create(
      mockReact.createElement(WorkoutDraftEditor, {
        editing: true,
        initialName: 'Upper & Lower',
        initialNotes: 'Warm up well',
        initialBanner: 'kettlebell',
        initialSignature: JSON.stringify([bench, row, squat]),
        exercises: [bench, row, squat],
        setExercises,
        updateExerciseSets: jest.fn(),
        addSetToExercise: jest.fn(),
        removeSetFromExercise: jest.fn(),
        clearExercises: jest.fn(),
        saving: false,
        error: null,
        onSave,
      })
    )
  })

  const texts = () =>
    tree.root
      .findAllByType('UiText')
      .map((node) => mockReact.Children.toArray(node.props.children).join(''))
  const button = (label) =>
    tree.root.findAllByType('Button').find((node) => node.props.children === label)

  // Step 1 shows guided edit details with prefilled name, banner, and notes
  expect(texts()).toContain('Edit workout')
  expect(tree.root.findAllByType('TextField')[0].props.value).toBe('Upper & Lower')
  expect(
    tree.root
      .findAllByType('Pressable')
      .find((node) => node.props.accessibilityLabel === 'Workout banner, Kettlebell')
  ).toBeDefined()
  expect(
    tree.root.findAllByType('Button').find((node) => node.props.accessibilityLabel === 'Edit notes')
  ).toBeDefined()
  expect(tree.root.findAllByType('ExerciseEditor')).toHaveLength(0)

  // Step 2 shows unified exercises + supersets and uses ctx: edit when adding exercises
  await act(async () => button('Next: Exercises').props.onPress())
  expect(texts()).toContain('Edit exercises')
  expect(tree.root.findAllByType('SupersetDraftCard')).toHaveLength(1)
  expect(tree.root.findAllByType('ExerciseEditor')).toHaveLength(1)

  const addButton = tree.root
    .findAllByType('Button')
    .find((node) => node.props.accessibilityLabel === 'Add exercises')
  await act(async () => addButton.props.onPress())
  expect(mockRouter.push).toHaveBeenCalledWith({
    pathname: '/exercises/search',
    params: { ctx: 'edit', workoutName: 'Upper & Lower' },
  })

  // Step 2 header left navigates back to Step 1 details
  const headerLeft = tree.root.findByType('Screen').props.options.headerLeft()
  await act(async () => headerLeft.props.onPress())
  expect(texts()).toContain('Edit workout')
  await act(async () =>
    tree.root.findAllByType('TextField')[0].props.onChangeText('Upper & Lower B')
  )
  expect(mockPreventRemoveEnabled).toBe(true)

  // Step 2 primary action saves changes
  await act(async () => button('Next: Exercises').props.onPress())
  await act(async () => button('Save changes').props.onPress())
  expect(onSave).toHaveBeenCalledWith('Upper & Lower B', 'Warm up well', 'kettlebell')
  await act(async () => tree.unmount())
})
