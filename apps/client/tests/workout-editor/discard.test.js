const mockReact = require('react')
const { act, create } = require('react-test-renderer')

const mockAlert = jest.fn()
const mockRouter = { back: jest.fn(), push: jest.fn(), replace: jest.fn() }
let mockOnPreventRemove
let mockPreventRemoveEnabled

jest.mock('react-native', () => ({
  Alert: { alert: mockAlert },
  KeyboardAvoidingView: 'KeyboardAvoidingView',
  Platform: { OS: 'ios' },
  ScrollView: 'ScrollView',
  Pressable: 'Pressable',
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
jest.mock('../../components/ui/icons', () => ({ Check: 'Check' }))
jest.mock('../../components/ui/useCadenceColors', () => ({ useCadenceColors: () => ({}) }))
jest.mock('../../features/exercises', () => ({ ExerciseEditor: 'ExerciseEditor' }))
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
  const radios = () =>
    tree.root.findAllByType('Pressable').filter((n) => n.props.accessibilityRole === 'radio')
  const selected = () =>
    radios()
      .filter((n) => n.props.accessibilityState.checked)
      .map((n) => n.props.accessibilityLabel)
  expect(selected()).toEqual(['No banner'])
  expect(mockPreventRemoveEnabled).toBe(false)
  await act(async () => radios()[1].props.onPress())
  expect(selected()).toEqual(['Kettlebell banner'])
  expect(mockPreventRemoveEnabled).toBe(true)
  await act(async () => radios()[2].props.onPress())
  expect(mockPreventRemoveEnabled).toBe(false)
  await act(async () => radios()[0].props.onPress())
  await act(async () =>
    tree.root
      .findAllByType('Button')
      .find((n) => n.props.children === 'Save workout')
      .props.onPress()
  )
  expect(onSave).toHaveBeenCalledWith('Leg day', 'Light', 'plates')
  await act(async () => tree.unmount())
})
