jest.mock('uniwind', () => ({ useUniwind: () => ({ theme: 'material-light' }) }))
jest.mock('react-native', () => ({ Pressable: 'Pressable', View: 'View' }))
jest.mock('@expo/ui/swift-ui', () => ({
  Button: 'NativeButton',
  ContextMenu: Object.assign(({ children }) => children, {
    Trigger: 'Trigger',
    Preview: 'Preview',
    Items: 'Items',
  }),
  Host: 'Host',
  RNHostView: 'RNHostView',
  Menu: 'Menu',
  Text: 'NativeText',
  VStack: 'VStack',
}))
jest.mock('@expo/ui/swift-ui/modifiers', () => ({
  accessibilityLabel: (label) => ({ label }),
  disabled: (disabled) => ({ disabled }),
  font: jest.fn(),
  frame: jest.fn(),
  padding: jest.fn(),
}))
jest.mock('react-native-gesture-handler/ReanimatedSwipeable', () => 'Swipeable')
jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: { View: 'AnimatedView' },
  useAnimatedStyle: (fn) => fn(),
}))
jest.mock('../../components/ui/Controls', () => ({ UiText: 'UiText' }))
jest.mock('../../components/ui/icons', () => ({
  ChevronDown: 'ChevronDown',
  MoreHorizontal: 'MoreHorizontal',
  Check: 'Check',
  Plus: 'Plus',
}))
jest.mock('../../components/ui/useCadenceColors', () => ({ useCadenceColors: () => ({}) }))
jest.mock('@shopify/flash-list', () => ({
  FlashList: ({ data, renderItem }) => renderItem({ item: data[0] }),
}))
jest.mock('../../components/ui/ErrorDisplay', () => ({}))
jest.mock('../../components/ui/LoadingSpinner', () => ({}))

const React = require('react')
const { act, create } = require('react-test-renderer')
const { Pressable } = require('react-native')
const { ActionMenu } = require('../../components/ui/ActionMenu')
const { ExerciseList } = require('../../features/exercises/components/ExerciseList')

let tree
afterEach(() => act(() => tree.unmount()))
function mount(component, props) {
  act(() => {
    tree = create(React.createElement(component, props))
  })
}

it('keeps the custom menu label, destructive role, and disabled actions on iOS', () => {
  const onPress = jest.fn()
  mount(ActionMenu, {
    label: 'Workout actions',
    trigger: React.createElement('Badge'),
    actions: [
      { label: 'Edit', disabled: true, onPress },
      { label: 'Delete', destructive: true, onPress },
    ],
  })
  const menu = tree.root.findByType('Menu')
  expect(menu.props.modifiers).toEqual([{ label: 'Workout actions' }, { disabled: false }])
  expect(menu.props.label.props.children.props.children.type).toBe('Badge')
  const [edit, remove] = menu.findAllByType('NativeButton')
  expect(edit.props.modifiers).toEqual([{ disabled: true }])
  expect(edit.props.onPress).toBeUndefined()
  expect(remove.props.role).toBe('destructive')
  act(() => remove.props.onPress())
  expect(onPress).toHaveBeenCalledTimes(1)
})

it('preserves independent primary button and menu disabled states', () => {
  mount(ActionMenu, {
    label: 'Options',
    disabled: true,
    actions: [],
    primaryAction: { label: 'Start', accessibilityLabel: 'Start workout', onPress: jest.fn() },
  })
  expect(tree.root.findByType('Menu').props.modifiers).toContainEqual({ disabled: true })
  expect(tree.root.findByType(Pressable).props.disabled).toBe(true)
})

it.each([true, false])(
  'previews and toggles the same exercise through either gesture, selected=%s',
  (selected) => {
    const exercise = { id: 'squat', name: 'Squat', primaryMuscles: ['Quads'], equipment: 'Barbell' }
    const onExerciseSelect = jest.fn()
    mount(ExerciseList, {
      exercises: [exercise],
      selectedExerciseIds: new Set(selected ? ['squat'] : []),
      onExerciseSelect,
    })
    const preview = tree.root.findByType('Preview')
    expect(preview.findAllByType('NativeText').map((t) => t.props.children)).toEqual([
      'Squat',
      'Quads · Barbell',
    ])
    expect(tree.root.findByType(Pressable).props.accessibilityState.checked).toBe(selected)
    const item = tree.root.findByType('NativeButton')
    expect(item.props.label).toBe(selected ? 'Deselect' : 'Select')
    act(() => item.props.onPress())
    expect(onExerciseSelect).toHaveBeenCalledWith(exercise)
    const close = jest.fn()
    const swipe = tree.root.findByType('Swipeable')
    let buttons
    act(() => {
      buttons = create(swipe.props.renderRightActions({ value: 1 }, null, { close }))
    })
    expect(onExerciseSelect).toHaveBeenCalledTimes(1)
    act(() => buttons.root.findByType(Pressable).props.onPress())
    expect(close).toHaveBeenCalledTimes(1)
    expect(onExerciseSelect).toHaveBeenCalledTimes(2)
    act(() => buttons.unmount())
  }
)
