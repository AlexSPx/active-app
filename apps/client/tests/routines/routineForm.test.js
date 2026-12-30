jest.mock('../../features/exercises/components/ExerciseEditor', () => 'ExerciseEditor')
jest.mock('../../features/exercises/components/ExerciseList', () => ({
  ExerciseList: 'ExerciseList',
}))
jest.mock('../../components/ui/ActionMenu', () => ({ ActionMenu: 'ActionMenu' }))
jest.mock('../../features/routines/components/PatternSelector', () => ({
  PatternSelector: 'PatternSelector',
}))
jest.mock('react-native', () => {
  const React = require('react')
  const primitive = (name) =>
    function Primitive({ children, ...props }) {
      return React.createElement(name, props, children)
    }
  return {
    Alert: { alert: jest.fn() },
    BackHandler: { addEventListener: () => ({ remove: jest.fn() }) },
    KeyboardAvoidingView: primitive('KeyboardAvoidingView'),
    Keyboard: { dismiss: jest.fn() },
    Platform: { OS: 'android' },
    ScrollView: primitive('ScrollView'),
    Switch: primitive('Switch'),
    View: primitive('View'),
  }
})
jest.mock('expo-router', () => ({
  router: { back: jest.fn(), push: jest.fn(), replace: jest.fn() },
  useNavigation: () => global.__routineNavigation,
  useFocusEffect: () => {},
}))
jest.mock('expo-router/react-navigation', () => ({
  usePreventRemove: (...args) => global.__routinePreventRemove.push(args),
}))
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ bottom: 0 }) }))
jest.mock('@react-native-community/datetimepicker', () => 'DateTimePicker')
jest.mock('../../components/ui/Controls', () => {
  const React = require('react')
  return {
    Button: ({ children, ...props }) =>
      React.createElement(
        'Button',
        props,
        typeof children === 'string' ? React.createElement('Text', null, children) : children
      ),
    TextField: (props) => React.createElement('Input', props),
    UiText: ({ children, ...props }) => React.createElement('Text', props, children),
  }
})
jest.mock('../../components/ui/useCadenceColors', () => ({
  useCadenceColors: () => ({
    accent: '#624572',
    onAccent: '#faf5fc',
    divider: '#dcd0e4',
    background: '#faf7fc',
    foreground: '#2d2235',
  }),
}))
jest.mock('../../features/routines/components/RoutineSheet', () => ({
  RoutineSheet: require('../../components/ui/CadenceOverlay').CadenceOverlay,
}))
jest.mock('../../components/ui/CadenceOverlay', () => ({
  CadenceOverlay: ({ children, ...props }) =>
    require('react').createElement('CadenceOverlay', props, props.open ? children : null),
}))
jest.mock('../../components/ui/icons', () => {
  const Icon = () => null
  return { ChevronDown: Icon, Check: Icon, ChevronLeft: Icon, ChevronRight: Icon, Plus: Icon }
})
jest.mock('../../navigation/BackHeaderButton', () => ({ BackHeaderButton: () => null }))
jest.mock('../../features/workouts', () => ({
  useWorkouts: () => ({ workouts: [{ id: 'upper' }], loading: false }),
}))
jest.mock('../../features/routines/components/GuidedRoutinePattern', () => ({
  GuidedRoutinePattern: (props) => {
    const React = require('react')
    const { Button } = require('../../components/ui/Controls')
    const { router } = require('expo-router')
    return React.createElement(
      'GuidedPattern',
      props,
      React.createElement(
        Button,
        {
          onPress: () => router.push('/workouts/new?returnTo=routine'),
        },
        'Create workout'
      )
    )
  },
}))
jest.mock('../../lib/sync', () => ({ syncEngine: { resolveId: (_table, id) => id } }))

global.__routinePreventRemove = []
global.__routineNavigation = { setOptions: jest.fn(), dispatch: jest.fn() }

const React = require('react')
const { act, create } = require('react-test-renderer')
const { Alert } = require('react-native')
const { router } = require('expo-router')
const { RoutineForm } = require('../../features/routines/components/RoutineForm')

const initialValues = {
  name: 'Strength',
  description: 'Keep reps crisp.',
  routineType: 'SEQUENTIAL',
  pattern: [{ dayIndex: 1, dayType: 'WORKOUT', workoutId: 'upper' }],
  active: false,
  startDate: new Date('2026-10-01T00:00:00.000Z'),
}

function renderForm(overrides = {}) {
  const props = {
    initialValues,
    loading: false,
    error: null,
    onClearError: jest.fn(),
    onSave: jest.fn().mockResolvedValue(false),
    ...overrides,
  }
  let renderer
  act(() => {
    renderer = create(React.createElement(RoutineForm, props))
  })
  return { renderer, props }
}

function button(renderer, label) {
  return renderer.root
    .findAllByType('Button')
    .find((item) => item.findAllByType('Text').some((text) => text.children.join('') === label))
}

function visibleText(renderer) {
  return renderer.root.findAllByType('Text').map((node) => node.children.join(''))
}

beforeEach(() => {
  jest.clearAllMocks()
  global.__routinePreventRemove.length = 0
  global.__routineNavigation = { setOptions: jest.fn(), dispatch: jest.fn() }
})

test('edit mode uses the guided flow with prefilled values, retains data on failed save, and allows retry', async () => {
  const onSave = jest.fn().mockResolvedValue(false)
  const onClearError = jest.fn()
  const { renderer, props } = renderForm({ onSave, onClearError })

  expect(visibleText(renderer)).toContain('Edit routine')
  expect(renderer.root.findAllByType('Input')[0].props.value).toBe('Strength')
  expect(
    renderer.root
      .findAllByType('Button')
      .some((item) => item.props.accessibilityLabel === 'Edit notes')
  ).toBe(true)

  act(() => renderer.root.findAllByType('Input')[0].props.onChangeText('Strength and mobility'))
  expect(onClearError).toHaveBeenCalled()
  act(() => button(renderer, 'Next: Training plan').props.onPress())
  expect(visibleText(renderer)).toContain('Edit training plan')
  expect(renderer.root.findByType('GuidedPattern').props.pattern).toEqual(initialValues.pattern)

  await act(async () => button(renderer, 'Save changes').props.onPress())
  expect(onSave).toHaveBeenCalledTimes(1)
  expect(onSave.mock.calls[0][0].name).toBe('Strength and mobility')
  expect(onSave.mock.calls[0][0].description).toBe('Keep reps crisp.')

  props.error = 'Save failed. Please try again.'
  act(() => renderer.update(React.createElement(RoutineForm, props)))
  expect(visibleText(renderer)).toContain(props.error)

  await act(async () => button(renderer, 'Save changes').props.onPress())
  expect(onSave).toHaveBeenCalledTimes(2)
  expect(onSave.mock.calls[1][0].name).toBe('Strength and mobility')
  expect(router.back).not.toHaveBeenCalled()

  // Back to Details preserves edited name
  const back = global.__routineNavigation.setOptions.mock.calls.at(-1)[0].headerLeft
  act(() => back().props.onPress())
  expect(renderer.root.findAllByType('Input')[0].props.value).toBe('Strength and mobility')
  act(() => renderer.unmount())
})

test('explicit discard disables prevention and repeats only after confirmation', () => {
  const { renderer } = renderForm()

  act(() => renderer.root.findAllByType('Input')[0].props.onChangeText('Unsaved routine'))

  const [prevent, listener] = global.__routinePreventRemove.at(-1)
  expect(prevent).toBe(true)
  const repeat = jest.fn()
  act(() => listener({ repeat }))
  expect(repeat).not.toHaveBeenCalled()
  expect(Alert.alert).toHaveBeenCalledWith(
    'Discard this routine?',
    expect.any(String),
    expect.any(Array)
  )
  const buttons = Alert.alert.mock.calls[0][2]
  act(() => buttons.find((item) => item.text === 'Discard routine').onPress())
  expect(repeat).toHaveBeenCalledTimes(1)
  expect(global.__routinePreventRemove.at(-1)[0]).toBe(false)
  act(() => renderer.unmount())
})

test('fixing the pattern clears a stale save error and enables saving on step 2', async () => {
  const onClearError = jest.fn()
  const onSave = jest.fn().mockResolvedValue(true)
  const { renderer } = renderForm({
    error: 'Old save error',
    onClearError,
    onSave,
    initialValues: {
      ...initialValues,
      pattern: [{ dayIndex: 1, dayType: 'WORKOUT', workoutId: null }],
    },
  })

  act(() => button(renderer, 'Next: Training plan').props.onPress())
  // Validation blocks saving when a training day has no workout
  await act(async () => button(renderer, 'Save changes').props.onPress())
  expect(onSave).not.toHaveBeenCalled()

  act(() =>
    renderer.root
      .findByType('GuidedPattern')
      .props.onChange([{ dayIndex: 1, dayType: 'WORKOUT', workoutId: 'upper' }])
  )
  expect(onClearError).toHaveBeenCalledTimes(1)

  await act(async () => button(renderer, 'Save changes').props.onPress())
  expect(onSave).toHaveBeenCalledTimes(1)
  act(() => renderer.unmount())
})

test('create-workout detour from step 2 leaves the routine form draft mounted and intact', () => {
  const { renderer } = renderForm()
  act(() => renderer.root.findAllByType('Input')[0].props.onChangeText('Draft to keep'))
  act(() => button(renderer, 'Next: Training plan').props.onPress())
  act(() => button(renderer, 'Create workout').props.onPress())

  expect(router.push).toHaveBeenCalledWith('/workouts/new?returnTo=routine')
  const back = global.__routineNavigation.setOptions.mock.calls.at(-1)[0].headerLeft
  act(() => back().props.onPress())
  expect(renderer.root.findAllByType('Input')[0].props.value).toBe('Draft to keep')
  act(() => renderer.unmount())
})

test('create mode gates Details, preserves cycle and flexible drafts, and shows start date when active', async () => {
  const { renderer } = renderForm({ initialValues: undefined })
  expect(visibleText(renderer)).toContain('Create routine')
  expect(renderer.root.findAllByType('GuidedPattern')).toHaveLength(0)

  act(() => button(renderer, 'Next: Training plan').props.onPress())
  expect(renderer.root.findAllByType('GuidedPattern')).toHaveLength(0)

  act(() => renderer.root.findAllByType('Input')[0].props.onChangeText('Strength week'))
  act(() => button(renderer, 'Next: Training plan').props.onPress())
  expect(visibleText(renderer)).toContain('Build your routine')
  expect(renderer.root.findAllByType('Input')).toHaveLength(0)

  const day = { dayIndex: 1, dayType: 'WORKOUT', workoutId: 'upper' }
  const rest = { dayIndex: 2, dayType: 'REST', workoutId: null }
  act(() => renderer.root.findByType('GuidedPattern').props.onChange([day, rest]))
  expect(
    renderer.root
      .findAllByType('Button')
      .some((item) => item.props.accessibilityLabel?.startsWith('Start date,'))
  ).toBe(false)

  act(() => renderer.root.findByType('Switch').props.onValueChange(true))
  expect(
    renderer.root
      .findAllByType('Button')
      .some((item) => item.props.accessibilityLabel?.startsWith('Start date,'))
  ).toBe(true)
  expect(button(renderer, 'Save & set active')).toBeDefined()

  act(() => renderer.root.findByType('Switch').props.onValueChange(false))
  expect(button(renderer, 'Save routine')).toBeDefined()

  const back = () =>
    global.__routineNavigation.setOptions.mock.calls.at(-1)[0].headerLeft().props.onPress()
  act(back)
  expect(renderer.root.findAllByType('Input')[0].props.value).toBe('Strength week')
  act(() => button(renderer, 'Flexible week').props.onPress())
  act(() => button(renderer, 'Next: Training plan').props.onPress())
  expect(renderer.root.findByType('GuidedPattern').props.pattern).toEqual([day])
  act(back)
  act(() => button(renderer, 'Repeating cycle').props.onPress())
  act(() => button(renderer, 'Next: Training plan').props.onPress())
  expect(renderer.root.findByType('GuidedPattern').props.pattern).toEqual([day, rest])
  act(() => renderer.unmount())
})

test('edit mode for an active routine shows its prefilled start date and Save & set active action', () => {
  const { renderer } = renderForm({
    initialValues: { ...initialValues, active: true },
  })
  act(() => button(renderer, 'Next: Training plan').props.onPress())
  expect(
    renderer.root
      .findAllByType('Button')
      .some((item) => item.props.accessibilityLabel?.startsWith('Start date,'))
  ).toBe(true)
  expect(button(renderer, 'Save & set active')).toBeDefined()
  act(() => renderer.unmount())
})

test('onboarding creates workouts inline, keeps rest days across pattern changes and saves once', async () => {
  const onSave = jest.fn().mockResolvedValue(true)
  const { renderer } = renderForm({ onboarding: true, initialValues: undefined, onSave })
  const press = (label) => act(() => button(renderer, label).props.onPress())
  expect(visibleText(renderer)).toContain('Build your routine')
  press('Save routine')
  expect(onSave).not.toHaveBeenCalled()
  press('Add exercises')
  const picker = () => renderer.root.findByType('ExerciseList').props
  const [first, second] = picker().exercises.filter((e) => e.category !== 'CARDIO')
  act(() => picker().onExerciseSelect(first))
  act(() => picker().onExerciseSelect(second))
  press('Add 2 exercises')
  expect(renderer.root.findAllByType('ExerciseEditor')).toHaveLength(2)
  press('Rest day')
  act(() =>
    renderer.root
      .findAllByType('ActionMenu')[0]
      .props.actions.find((a) => a.label === 'Duplicate workout')
      .onPress()
  )
  const editor = renderer.root.findAllByType('ExerciseEditor')[0].props
  act(() => editor.onUpdateSets(first.id, [{ weight: 5, reps: 12 }]))
  const pattern = () => renderer.root.findByType('PatternSelector').props
  act(() => pattern().onChange('WEEKLY_COMPLETION'))
  expect(visibleText(renderer)).not.toContain('Rest day')
  act(() => pattern().onChange('SEQUENTIAL'))
  await act(async () => button(renderer, 'Save routine').props.onPress())
  expect(onSave).toHaveBeenCalledTimes(1)
  const [routine, drafts] = onSave.mock.calls[0]
  expect(routine.active).toBe(true)
  expect(routine.pattern).toEqual([
    { dayType: 'WORKOUT', dayIndex: 1, workoutId: drafts[0].id },
    { dayType: 'REST', dayIndex: 2, workoutId: null },
    { dayType: 'WORKOUT', dayIndex: 3, workoutId: drafts[1].id },
  ])
  expect(drafts[0].exercises[0].sets[0].reps).toBe(10)
  expect(drafts[1].exercises[0].sets[0].reps).toBe(12)
  expect(router.push).not.toHaveBeenCalled()
  expect(router.replace).toHaveBeenCalledWith('/onboarding/notifications')
  act(() => renderer.unmount())
})
