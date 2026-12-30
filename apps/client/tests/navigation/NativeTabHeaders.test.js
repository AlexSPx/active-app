const React = require('react')
const { act, create } = require('react-test-renderer')
const mockPush = jest.fn()
const mockClear = jest.fn()
jest.mock('expo-router', () => {
  const React = require('react')
  const Stack = 'Stack'
  return {
    useRouter: () => ({ push: mockPush }),
    Stack: Object.assign(({ children, ...props }) => React.createElement(Stack, props, children), {
      Screen: 'Screen',
      SearchBar: React.forwardRef((props, ref) => {
        React.useImperativeHandle(ref, () => ({ clearText: mockClear }))
        return React.createElement('SearchBar', props)
      }),
    }),
  }
})
jest.mock('react-native-screens', () => ({
  ScreenStack: 'ScreenStack',
  ScreenStackItem: 'ScreenStackItem',
}))
jest.mock('../../components/ui/useCadenceColors', () => ({ useCadenceColors: () => ({}) }))
jest.mock('../../components/ui/CardActions', () => ({}))
jest.mock('../../components/ui/TrainingBadge', () => ({}))
jest.mock('../../components/ui/icons', () => new Proxy({}, { get: () => () => null }))
jest.mock('../../components/ui/Controls', () => ({
  Button: 'Button',
  IconButton: 'IconButton',
  UiText: 'Text',
  TextField: 'TextField',
}))
jest.mock('../../components/ui/CadenceOverlay', () => ({ CadenceOverlay: () => null }))
jest.mock('../../features/settings/stores/settingsStore', () => ({
  useSettingsStore: (selector) => selector({ recentExercises: [], favoriteExercises: [] }),
}))
jest.mock('../../features/exercises/components/ExerciseDemo', () => ({
  preloadExerciseDemo: jest.fn(),
}))
jest.mock('../../features/exercises/components/MuscleAtlas', () => ({}))
jest.mock('../../utils/haptics', () => ({}))
jest.mock('react-native-reanimated', () => ({}))
jest.mock('@shopify/flash-list', () => ({
  FlashList: ({ ListHeaderComponent, data }) =>
    require('react').createElement('List', { data }, ListHeaderComponent),
}))

const { TodayNavigation } = require('../../navigation/TodayNavigation')
const ExercisesLayout = require('../../app/(tabs)/exercises/_layout').default
const Exercises = require('../../app/(tabs)/exercises').default
const {
  ExerciseCollectionScreen,
} = require('../../features/exercises/components/ExerciseCollectionScreen')
let view
function render(component) {
  act(() => {
    view = create(React.createElement(component))
  })
  return view.root
}
afterEach(() => act(() => view.unmount()))

test('Only Today uses a large title and both headers keep native Settings', () => {
  const header = render(TodayNavigation).findByType('ScreenStackItem').props.headerConfig
  expect(header).toMatchObject({
    largeTitle: true,
    backgroundColor: 'transparent',
    largeTitleBackgroundColor: 'transparent',
    hideShadow: true,
  })
  act(() => view.update(React.createElement(ExercisesLayout)))
  const options = view.root.findByType('Stack').props.screenOptions
  expect(options.headerLargeTitleEnabled).toBe(false)
  for (const button of [
    header.headerRightBarButtonItems[0],
    options.unstable_headerRightItems()[0],
  ]) {
    expect(button.icon).toEqual({ type: 'sfSymbol', name: 'gearshape' })
    expect(button.accessibilityLabel).toBe('Settings')
    button.onPress()
  }
  expect(mockPush.mock.calls).toEqual([['/settings'], ['/settings']])
})

test('expanding search filters exercises, cancels and clears with the other filters', () => {
  const root = render(Exercises)
  const search = root.findByType('SearchBar')
  expect(search.props.placement).toBe('integratedButton')
  expect(root.findAllByType('TextField')).toHaveLength(0)
  const results = () => root.findByType('List').props.data.length
  const total = results()
  const query = () => act(() => search.props.onChangeText({ nativeEvent: { text: 'squat' } }))
  query()
  expect(results()).toBeGreaterThan(0)
  expect(results()).toBeLessThan(total)
  act(search.props.onCancelButtonPress)
  expect(results()).toBe(total)
  query()
  act(root.findByProps({ accessibilityLabel: 'Clear all filters' }).props.onPress)
  expect(mockClear).toHaveBeenCalledTimes(1)
  expect(results()).toBe(total)
})

test('embedded picker keeps its inline field', () => {
  const root = render(ExerciseCollectionScreen)
  expect(root.findAllByType('SearchBar')).toHaveLength(0)
  expect(root.findByType('TextField').props.accessibilityLabel).toBe('Search exercise collection')
})
