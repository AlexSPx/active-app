jest.mock('@expo/ui/swift-ui', () => ({ Host: 'SwiftHost', Capsule: 'Capsule' }))
jest.mock('@expo/ui/swift-ui/modifiers', () => ({ foregroundStyle: (value) => value }))
jest.mock('expo-image', () => ({ Image: 'Image' }))
const React = require('react')
const { act, create } = require('react-test-renderer')

jest.mock('expo-glass-effect', () => ({
  GlassView: 'GlassView',
  isLiquidGlassAvailable: jest.fn(() => true),
  isGlassEffectAPIAvailable: jest.fn(() => true),
}))
jest.mock('expo-linear-gradient', () => ({ LinearGradient: 'LinearGradient' }))
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }))

jest.mock('react-native', () => ({
  Pressable: (props) =>
    require('react').createElement(
      'Pressable',
      props,
      typeof props.children === 'function' ? props.children({ pressed: false }) : props.children
    ),
  View: (props) => require('react').createElement('View', props, props.children),
  Platform: { OS: 'android' },
  AccessibilityInfo: {
    addEventListener: jest.fn(() => ({ remove: jest.fn() })),
    isReduceTransparencyEnabled: jest.fn(async () => false),
  },
  AppState: { addEventListener: jest.fn(() => ({ remove: jest.fn() })) },
  Keyboard: { addListener: jest.fn(() => ({ remove: jest.fn() })) },
  useWindowDimensions: jest.fn(() => ({ width: 400, fontScale: 1 })),
  I18nManager: { isRTL: false },
}))
const mockSelectionHaptic = jest.fn()
jest.mock('../../utils/haptics', () => ({
  haptics: { selection: (...args) => mockSelectionHaptic(...args) },
}))
jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: {
    View: (props) => require('react').createElement('AnimatedView', props, props.children),
  },
  useSharedValue: (value) => require('react').useRef({ value }).current,
  useAnimatedStyle: (callback) => callback(),
  useReducedMotion: () => false,
  withTiming: jest.fn((value) => value),
  withSpring: jest.fn((value) => value),
  Easing: { out: (easing) => easing, cubic: 'cubic' },
}))
jest.mock('@expo/ui/jetpack-compose', () => {
  const React = require('react')
  const mockComponent = (name) => (props) => React.createElement(name, props, props.children)
  const HorizontalFloatingToolbar = mockComponent('HorizontalFloatingToolbar')
  const FloatingActionButton = mockComponent('FloatingActionButton')
  FloatingActionButton.Icon = mockComponent('FloatingActionButtonIcon')
  const TopAppBar = mockComponent('TopAppBar')
  TopAppBar.Title = mockComponent('Title')
  TopAppBar.Actions = mockComponent('Actions')
  const SegmentedButton = mockComponent('SegmentedButton')
  SegmentedButton.Label = mockComponent('Label')
  const components = [
    'Box',
    'Column',
    'Host',
    'Icon',
    'Row',
    'Text',
    'IconButton',
    'SingleChoiceSegmentedButtonRow',
  ]
  return {
    ...Object.fromEntries(
      components.map((name) => [name, (props) => React.createElement(name, props, props.children)])
    ),
    AnimatedVisibility: ({ visible, children }) => (visible ? children : null),
    EnterTransition: { fadeIn: () => ({ plus: jest.fn() }), expandHorizontally: jest.fn() },
    ExitTransition: { fadeOut: () => ({ plus: jest.fn() }), shrinkHorizontally: jest.fn() },
    TopAppBar,
    SegmentedButton,
    HorizontalFloatingToolbar,
    FloatingActionButton,
  }
})
jest.mock('@expo/ui/jetpack-compose/modifiers', () => ({
  background: jest.fn(),
  clip: jest.fn(),
  defaultMinSize: jest.fn(),
  fillMaxWidth: jest.fn(),
  height: jest.fn(),
  padding: jest.fn(),
  selectable: (selected, onPress, role) => ({ selected, onPress, role }),
  selectableGroup: jest.fn(),
  semantics: jest.fn(),
  Shapes: { RoundedCorner: jest.fn() },
  size: jest.fn(),
  weight: jest.fn(),
  tween: jest.fn(),
}))
jest.mock('../../features/settings/stores/settingsStore', () => ({
  useSettingsStore: (selector) => selector({ theme: 'system' }),
}))
jest.mock('expo-router/js-tabs', () => ({
  BottomTabBar: (props) => require('react').createElement('BottomTabBar', props),
}))
jest.mock('expo-router/react-navigation', () => ({
  PlatformPressable: (props) =>
    require('react').createElement('PlatformPressable', props, props.children),
}))
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 24, right: 0, bottom: 0, left: 0 }),
}))
jest.mock('uniwind', () => ({
  useUniwind: () => ({ theme: 'light' }),
  useCSSVariable: () => [
    '#faf7fc',
    '#2d2235',
    '#76627e',
    '#dcd0e4',
    '#624572',
    '#faf5fc',
    '#2d2235',
    '#38594f',
  ],
  useResolveClassNames: (className) =>
    ({
      'bg-navigation': { backgroundColor: '#f0e9f5' },
      'bg-secondary-container': { backgroundColor: '#d3ddf2' },
    })[className] ?? {},
}))
jest.mock('../../components/ui/Controls', () => {
  const React = require('react')
  return {
    UiText: ({ children, ...props }) => React.createElement('Text', props, children),
  }
})
jest.mock('expo-router', () => {
  const React = require('react')
  const Tabs = (props) => {
    const { useTabContentInset } = require('../../navigation/TabContentInset')
    return React.createElement(
      'Tabs',
      { ...props, contentBottomInset: useTabContentInset() },
      props.children,
      props.tabBar({
        state: {
          index: 0,
          routes: React.Children.map(props.children, (child) => ({ key: child.props.name })),
        },
        descriptors: Object.fromEntries(
          React.Children.map(props.children, (child) => child.props).map(({ name, options }) => [
            name,
            { options },
          ])
        ),
      })
    )
  }
  Tabs.Screen = (props) => React.createElement('TabScreen', props)
  return {
    Tabs,
    Link: 'Link',
    usePathname: jest.fn(() => '/'),
    useSegments: () => ['(tabs)', 'index'],
    useFocusEffect: (callback) => React.useEffect(callback, [callback]),
    useRouter: () => ({ push: mockPush }),
  }
})
jest.mock('../../components/ui/icons', () => ({
  CalendarDays: () => null,
  Check: () => null,
  Home: () => null,
  History: () => null,
  Dumbbell: () => null,
  Settings: () => null,
  Clock: () => null,
}))
jest.mock('../../features/workout-session', () => ({
  RunningWorkoutStrip: require('../../features/workout-session/components/RunningWorkoutStrip')
    .default,
}))
jest.mock('../../features/workout-session/stores/runningWorkoutStore', () => ({
  useRunningWorkoutStore: (selector) => (selector ? selector(mockStore) : mockStore),
}))

const { AccessibilityInfo, Keyboard, Platform, useWindowDimensions } = require('react-native')
const TabLayout = require('../../app/(tabs)/_layout').default
const mockPush = jest.fn()
const mockStore = {
  runningWorkout: null,
  isWorkoutRunning: () => !!mockStore.runningWorkout,
  getElapsedTime: () => 65000,
}
let view
beforeEach(() => {
  jest.useFakeTimers()
  jest.clearAllMocks()
  mockStore.runningWorkout = null
  useWindowDimensions.mockReturnValue({ width: 400, fontScale: 1 })
})
afterEach(() => {
  Platform.OS = 'android'
  act(() => view.unmount())
  jest.useRealTimers()
})
const options = () => view.root.findByType('Tabs').props.screenOptions
const bar = () => view.root.findByType('BottomTabBar')
const bottomInset = () => view.root.findByType('Tabs').props.contentBottomInset
const keyboard = (event) => Keyboard.addListener.mock.calls.find(([name]) => name === event)[1]()

test('idle tabs reserve content space and grow for larger text', () => {
  act(() => {
    view = create(React.createElement(TabLayout))
  })
  expect(view.root.findAllByType('Pressable')).toHaveLength(0)
  const normal = options()
  expect(normal.sceneStyle.backgroundColor).toBe('transparent')
  expect(normal.sceneStyle.paddingBottom).toBeUndefined()
  const normalInset = bottomInset()
  expect(normalInset).toBeGreaterThan(normal.tabBarStyle.height)
  useWindowDimensions.mockReturnValue({ width: 400, fontScale: 1.5 })
  act(() => view.update(React.createElement(TabLayout)))
  expect(options().tabBarStyle.height).toBeGreaterThan(normal.tabBarStyle.height)
  expect(bottomInset()).toBeGreaterThan(normalInset)
})

test('Android tab header renders the page title and opens settings', () => {
  const { TabHeader } = require('../../navigation/TabHeader.android')
  act(() => {
    view = create(React.createElement(TabHeader, { title: 'Today' }))
  })
  expect(view.root.findByType('Title').findByType('Text').props.children).toBe('Today')
  const settings = view.root.findByType('IconButton')
  expect(settings.findByType('Icon').props.contentDescription).toBe('Settings')
  act(settings.props.onClick)
  expect(mockPush).toHaveBeenCalledWith('/settings')
})

test('library selection only navigates on a change of destination', () => {
  const { WorkoutTabs } = require('../../navigation/WorkoutTabs.tsx')
  const onSelect = jest.fn()
  act(() => {
    view = create(React.createElement(WorkoutTabs, { current: 'Workouts', onSelect }))
  })
  const [workouts, routines] = view.root.findAllByType('Pressable')
  expect(workouts.props.accessibilityState.selected).toBe(true)
  act(workouts.props.onPress)
  expect(onSelect).not.toHaveBeenCalled()
  act(routines.props.onPress)
  expect(onSelect).toHaveBeenCalledWith('Routines')
  expect(mockSelectionHaptic).toHaveBeenCalledTimes(1)
})

test('the native toolbar selects the current route and honors tab press listeners', () => {
  const { AnimatedTabBar } = require('../../navigation/AnimatedTabBar.android')
  const routes = [
    { key: 'home', name: 'index' },
    { key: 'history', name: '(history)' },
    { key: 'workouts', name: '(workouts)' },
    { key: 'exercises', name: 'exercises' },
  ]
  const emit = jest.fn(() => ({ defaultPrevented: false }))
  const navigateToTab = jest.fn()
  const props = {
    state: { routes, index: 0 },
    descriptors: {
      home: { options: { title: 'Today', tabBarLabel: 'Home' } },
      history: { options: { title: 'History' } },
      workouts: { options: { title: 'Workouts' } },
      exercises: { options: { title: 'Exercises' } },
    },
    emitter: { emit },
    navigateToTab,
    onOpenCoach: jest.fn(),
  }

  act(() => {
    view = create(React.createElement(AnimatedTabBar, props))
  })

  expect(view.root.findByType('HorizontalFloatingToolbar').props.colors).toEqual({
    toolbarContainerColor: '#f0e9f5',
    toolbarContentColor: '#2d2235',
  })
  const coachButton = view.root.findByType('FloatingActionButton')
  expect(coachButton.findByType('Icon').props).toMatchObject({
    contentDescription: 'Open Coach',
    size: 22,
  })
  const { size } = require('@expo/ui/jetpack-compose/modifiers')
  expect(size).toHaveBeenLastCalledWith(56, 56)
  act(coachButton.props.onClick)
  expect(props.onOpenCoach).toHaveBeenCalledTimes(1)
  const tabs = view.root
    .findByType('HorizontalFloatingToolbar')
    .findAllByType('Row')
    .filter(({ props }) => props.modifiers.some((modifier) => modifier?.role === 'tab'))
  expect(tabs[0].findByType('Icon').props.modifiers).toBeUndefined()
  expect(tabs[0].findByType('Text').props).toMatchObject({ children: 'Home', color: '#2d2235' })
  expect(tabs.slice(1).flatMap((tab) => tab.findAllByType('Text'))).toHaveLength(0)
  const [home, history] = tabs.map(({ props }) =>
    props.modifiers.find((modifier) => modifier?.role === 'tab')
  )
  expect(home.selected).toBe(true)
  expect(history.selected).toBe(false)
  act(home.onPress)
  expect(emit).toHaveBeenLastCalledWith({
    type: 'tabPress',
    target: 'home',
    canPreventDefault: true,
  })
  expect(navigateToTab).not.toHaveBeenCalled()
  emit.mockReturnValueOnce({ defaultPrevented: true })
  act(history.onPress)
  expect(navigateToTab).not.toHaveBeenCalled()
  act(history.onPress)
  expect(navigateToTab).toHaveBeenCalledWith('history')
  expect(mockSelectionHaptic).toHaveBeenCalledTimes(1)

  require('@expo/ui/jetpack-compose/modifiers').semantics.mockClear()
  useWindowDimensions.mockReturnValue({ width: 320, fontScale: 2 })
  act(() => {
    view.update(React.createElement(AnimatedTabBar, { ...props, state: { routes, index: 1 } }))
  })
  expect(size).toHaveBeenLastCalledWith(50, 50)
  expect(view.root.findAllByType('Text').map(({ props }) => props.children)).toEqual(['History'])
  const { semantics } = require('@expo/ui/jetpack-compose/modifiers')
  expect(semantics.mock.calls.map(([{ contentDescription }]) => contentDescription)).toEqual([
    'Home',
    'Workouts',
    'Exercises',
  ])
})

test('tab press animates a pill overlay on the UI thread and preserves handlers', () => {
  const { withTiming } = require('react-native-reanimated')
  act(() => {
    view = create(React.createElement(TabLayout))
  })
  const onPress = jest.fn()
  const onPressIn = jest.fn()
  const onPressOut = jest.fn()
  let button
  act(() => {
    button = create(options().tabBarButton({ onPress, onPressIn, onPressOut, children: 'Home' }))
  })
  const pressable = () => button.root.findByType('PlatformPressable')
  const overlay = button.root.findByType('AnimatedView')
  expect(overlay.props.pointerEvents).toBe('none')
  expect(overlay.props.style[0]).toMatchObject({
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    borderRadius: 9999,
  })
  expect(overlay.props.style[1].opacity).toBe(0)
  act(() => pressable().props.onPressIn('down'))
  expect(withTiming).toHaveBeenCalledWith(1, expect.objectContaining({ duration: 90 }))
  expect(onPressIn).toHaveBeenCalledWith('down')
  act(() => pressable().props.onPressOut('up'))
  expect(withTiming).toHaveBeenCalledWith(0, expect.objectContaining({ duration: 140 }))
  expect(onPressOut).toHaveBeenCalledWith('up')
  pressable().props.onPress()
  expect(onPress).toHaveBeenCalled()
  act(() => button.unmount())
})

test('a measured running shortcut clears the content, resumes the session, and hides for the keyboard', () => {
  mockStore.runningWorkout = {
    name: 'Morning workout',
    rest: { deadlineMs: Date.now() + 45000, setId: 'done' },
    currentExerciseIndex: 0,
    exercises: [{ name: 'Squat', sessionSets: [{ completed: true }, { completed: false }] }],
  }
  act(() => {
    view = create(React.createElement(TabLayout))
  })
  const shortcut = () => view.root.findByType('Pressable')
  expect(bar().parent.parent.findAllByType('Pressable')).toHaveLength(0)
  expect(options().tabBarStyle.backgroundColor).toBe('transparent')
  expect(options().sceneStyle.backgroundColor).toBe('transparent')
  expect(shortcut().props.accessibilityLabel).toBe('Resume Morning workout, workout in progress')
  expect(shortcut().props.accessibilityValue.text).toContain('1 of 2 sets complete')
  expect(shortcut().props.accessibilityValue.text).toContain('Squat. 1:05 elapsed. Rest 0:45')
  act(() => shortcut().props.onLayout({ nativeEvent: { layout: { height: 132 } } }))
  expect(bottomInset()).toBe(options().tabBarStyle.height + 8 + 132 + 8 + 16)
  act(() => shortcut().props.onPress())
  expect(mockPush).toHaveBeenCalledWith('/workouts/session')
  act(() => keyboard('keyboardDidShow'))
  expect(view.root.findAllByType('Pressable')).toHaveLength(0)
  expect(bottomInset()).toBe(0)
  expect(view.root.findAllByType('BottomTabBar')).toHaveLength(0)
  act(() => keyboard('keyboardDidHide'))
  expect(shortcut().props.accessibilityRole).toBe('button')
  expect(bottomInset()).toBe(options().tabBarStyle.height + 8 + 132 + 8 + 16)
  mockStore.runningWorkout = null
  act(() => view.update(React.createElement(TabLayout)))
  expect(view.root.findAllByType('Pressable')).toHaveLength(0)
  expect(view.root.findAllByType('BottomTabBar')).toHaveLength(1)
  expect(bottomInset()).toBe(options().tabBarStyle.height + 8 + 16)
})

test.each([0, 1, 2, 3])(
  'only the selected tab %i displays a label in either layout direction',
  (index) => {
    const { AnimatedTabBar } = require('../../navigation/AnimatedTabBar')
    const { I18nManager } = require('react-native')
    const routes = ['home', 'history', 'workouts', 'exercises'].map((key) => ({ key }))
    const descriptors = Object.fromEntries(
      routes.map(({ key }) => [key, { options: { title: key } }])
    )
    const render = (index) =>
      React.createElement(AnimatedTabBar, { state: { index, routes }, descriptors })
    act(() => {
      view = create(render(index))
    })
    const labels = () =>
      Object.values(bar().props.descriptors)
        .map(({ options }) =>
          typeof options.tabBarLabel === 'function'
            ? options.tabBarLabel()
            : (options.tabBarLabel ?? options.title)
        )
        .filter(Boolean)
    expect(labels()).toEqual([routes[index].key])
    I18nManager.isRTL = true
    try {
      const next = (index + 1) % routes.length
      act(() => view.update(render(next)))
      expect(labels()).toEqual([routes[next].key])
      expect(mockSelectionHaptic).toHaveBeenCalledTimes(1)
    } finally {
      I18nManager.isRTL = false
    }
  }
)

test('the dock adapts to narrow screens and hides on session records', () => {
  const { usePathname } = require('expo-router')
  useWindowDimensions.mockReturnValue({ width: 320, fontScale: 1 })
  usePathname.mockReturnValueOnce('/routines')
  act(() => {
    view = create(React.createElement(TabLayout))
  })
  const library = view.root
    .findAllByType('TabScreen')
    .find((tab) => tab.props.name === '(workouts)')
  expect(library.props.options).toMatchObject({ title: 'Routines', tabBarLabel: 'Workouts' })
  expect(view.root.findByType('LinearGradient').parent.props.style).toMatchObject({
    left: 6,
    right: 6,
  })
  expect(options().tabBarLabelPosition).toBe('beside-icon')
  expect(options().tabBarStyle.height).toBe(56)
  usePathname.mockReturnValueOnce('/record/123')
  act(() => view.update(React.createElement(TabLayout)))
  expect(view.root.findAllByType('BottomTabBar')).toHaveLength(0)
  expect(bottomInset()).toBe(0)
})

test('iOS uses glass for the tabs and Coach until Reduce Transparency is enabled', async () => {
  Platform.OS = 'ios'
  await act(async () => {
    view = create(React.createElement(TabLayout))
  })
  expect(view.root.findAllByType('GlassView')).toHaveLength(2)
  expect(view.root.findAllByType('GlassView').map((glass) => glass.props.glassEffectStyle)).toEqual(
    ['regular', 'regular']
  )
  expect(options().tabBarLabelPosition).toBe('below-icon')
  expect(options().tabBarItemStyle).toEqual({ flex: 1, flexBasis: 0, minWidth: 0 })
  expect(options().tabBarButton).toBeUndefined()
  expect(options().headerShown).toBe(false)
  expect(view.root.findByType('Link').props.href).toBe('/coach')
  expect(view.root.findByType('LinearGradient').props.style.height).toBeLessThan(
    options().tabBarStyle.height
  )
  const inset = bottomInset()
  const [, change] = AccessibilityInfo.addEventListener.mock.calls.find(
    ([event]) => event === 'reduceTransparencyChanged'
  )
  act(() => change(true))
  expect(view.root.findAllByType('GlassView')).toHaveLength(0)
  expect(view.root.findAllByType('LinearGradient')).toHaveLength(1)
  expect(bottomInset()).toBe(inset)
})

test('older iOS uses native frosted material unless Reduce Transparency is enabled', async () => {
  Platform.OS = 'ios'
  require('expo-glass-effect').isLiquidGlassAvailable.mockReturnValueOnce(false)
  await act(async () => {
    view = create(React.createElement(TabLayout))
  })
  expect(view.root.findAllByType('GlassView')).toHaveLength(0)
  expect(view.root.findAllByType('Capsule')).toHaveLength(2)
  expect(view.root.findByType('LinearGradient').props.style.height).toBeLessThan(
    options().tabBarStyle.height
  )
  const [, change] = AccessibilityInfo.addEventListener.mock.calls.find(
    ([event]) => event === 'reduceTransparencyChanged'
  )
  act(() => change(true))
  expect(view.root.findAllByType('Capsule')).toHaveLength(0)
  expect(view.root.findAllByType('LinearGradient')).toHaveLength(1)
})

test('iOS keeps the dock aligned with Coach at accessibility text sizes', () => {
  Platform.OS = 'ios'
  useWindowDimensions.mockReturnValue({ width: 402, fontScale: 2.1 })
  act(() => {
    view = create(React.createElement(TabLayout))
  })
  expect(options().tabBarAllowFontScaling).toBe(false)
  const coach = view.root.findByProps({ accessibilityLabel: 'Open Coach' })
  expect(coach.props.style.height).toBe(options().tabBarStyle.height)
})

test('iOS tab switches move just the highlight and leave all four labels and widths intact', () => {
  Platform.OS = 'ios'
  const { AnimatedTabBar } = require('../../navigation/AnimatedTabBar')
  const routes = ['Home', 'History', 'Workouts', 'Exercises'].map((key) => ({ key }))
  const descriptors = Object.fromEntries(
    routes.map(({ key }) => [key, { options: { tabBarLabel: key } }])
  )
  const render = (index) =>
    React.createElement(AnimatedTabBar, { state: { index, routes }, descriptors })
  act(() => {
    view = create(render(0))
  })
  for (const index of [3, 0, 2, 1, 0]) {
    act(() => view.update(render(index)))
    expect(bar().props.descriptors).toBe(descriptors)
    const [pill, position] = view.root.findByType('AnimatedView').props.style
    expect(pill.width).toBe('25%')
    expect(position.start).toBe(`${index * 25}%`)
  }
})
