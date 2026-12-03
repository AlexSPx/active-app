const React = require('react')
const { act, create } = require('react-test-renderer')

jest.mock('react-native', () => ({
  Pressable: (props) => require('react').createElement('Pressable', props, props.children),
  View: (props) => require('react').createElement('View', props, props.children),
  Platform: { OS: 'android' },
  Keyboard: { addListener: jest.fn(() => ({ remove: jest.fn() })) },
  useWindowDimensions: jest.fn(() => ({ width: 390, fontScale: 1 })),
  I18nManager: { isRTL: false },
}))
jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: {
    View: (props) => require('react').createElement('AnimatedView', props),
  },
  useSharedValue: (value) => require('react').useRef({ value }).current,
  useAnimatedStyle: (callback) => callback(),
  withSpring: jest.fn((value) => value),
  ReduceMotion: { System: 'system' },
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
  useCSSVariable: () => ['#faf7fc', '#2d2235', '#76627e', '#dcd0e4', '#624572', '#faf5fc'],
  useResolveClassNames: () => ({}),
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
      props.tabBar({ state: { index: 0, routes: [{}, {}, {}, {}] } })
    )
  }
  Tabs.Screen = () => null
  return {
    Tabs,
    usePathname: () => '/',
    useFocusEffect: (callback) => React.useEffect(callback, [callback]),
    useRouter: () => ({ push: mockPush }),
  }
})
jest.mock('../../components/ui/icons', () => ({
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

const { Keyboard, useWindowDimensions } = require('react-native')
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
  useWindowDimensions.mockReturnValue({ width: 390, fontScale: 1 })
})
afterEach(() => {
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
  useWindowDimensions.mockReturnValue({ width: 320, fontScale: 1.5 })
  act(() => view.update(React.createElement(TabLayout)))
  expect(options().tabBarStyle.height).toBeGreaterThan(normal.tabBarStyle.height)
  expect(bottomInset()).toBeGreaterThan(normalInset)
})

test('tab press shows a pill until release and preserves handlers', () => {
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
  expect(button.root.findAllByType('View')).toHaveLength(0)
  act(() => pressable().props.onPressIn('down'))
  const overlay = button.root.findByType('View')
  expect(overlay.props.pointerEvents).toBe('none')
  expect(overlay.props.style).toMatchObject({
    top: 4,
    bottom: 4,
    left: 4,
    right: 4,
    borderRadius: 9999,
  })
  expect(onPressIn).toHaveBeenCalledWith('down')
  act(() => pressable().props.onPressOut('up'))
  expect(button.root.findAllByType('View')).toHaveLength(0)
  expect(onPressOut).toHaveBeenCalledWith('up')
  pressable().props.onPress()
  expect(onPress).toHaveBeenCalled()
  act(() => button.unmount())
})

test('a measured running shortcut clears the content, resumes the session, and hides for the keyboard', () => {
  mockStore.runningWorkout = {
    name: 'Morning workout',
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
  const card = () => view.root.findAllByType('View').find((node) => node.props.onLayout)
  act(() => card().props.onLayout({ nativeEvent: { layout: { height: 132 } } }))
  expect(bottomInset()).toBe(options().tabBarStyle.height + 132 + 8 + 8 + 16)
  act(() => shortcut().props.onPress())
  expect(mockPush).toHaveBeenCalledWith('/workouts/session')
  act(() => keyboard('keyboardDidShow'))
  expect(view.root.findAllByType('Pressable')).toHaveLength(0)
  expect(bottomInset()).toBe(0)
  expect(view.root.findAllByType('BottomTabBar')).toHaveLength(0)
  act(() => keyboard('keyboardDidHide'))
  expect(shortcut().props.accessibilityRole).toBe('button')
  expect(bottomInset()).toBe(options().tabBarStyle.height + 132 + 8 + 8 + 16)
  mockStore.runningWorkout = null
  act(() => view.update(React.createElement(TabLayout)))
  expect(view.root.findAllByType('Pressable')).toHaveLength(0)
  expect(view.root.findAllByType('BottomTabBar')).toHaveLength(1)
  expect(bottomInset()).toBe(options().tabBarStyle.height + 8 + 16)
})

test('the shared highlight follows selection, bar width, and right-to-left layout', () => {
  const { AnimatedTabBar } = require('../../navigation/AnimatedTabBar')
  const { I18nManager } = require('react-native')
  const { withSpring } = require('react-native-reanimated')
  const routes = [{}, {}, {}, {}]
  const render = (index) => React.createElement(AnimatedTabBar, { state: { index, routes } })
  const highlight = () => view.root.findByType('AnimatedView').props
  act(() => {
    view = create(render(2))
  })
  act(() => {
    view.root
      .findAllByType('View')
      .find((node) => node.props.onLayout)
      .props.onLayout({ nativeEvent: { layout: { width: 400, height: 72 } } })
  })
  expect(highlight().pointerEvents).toBe('none')
  expect(highlight().style[0].start).toBe(22)
  expect(highlight().style[0].left).toBeUndefined()
  expect(highlight().style[0].width).toBe(56)
  expect(highlight().style[0].top).toBe(6)
  expect(highlight().style[0].height).toBe(32)
  expect(highlight().style[0].borderRadius).toBe(16)
  expect(highlight().style[2].transform).toEqual([{ translateX: 200 }])

  act(() => view.update(render(0)))
  expect(withSpring).toHaveBeenLastCalledWith(
    0,
    expect.objectContaining({ reduceMotion: 'system' })
  )
  act(() => view.update(render(3)))
  expect(withSpring).toHaveBeenLastCalledWith(
    3,
    expect.objectContaining({ reduceMotion: 'system' })
  )
  act(() => {
    view.root
      .findAllByType('View')
      .find((node) => node.props.onLayout)
      .props.onLayout({ nativeEvent: { layout: { width: 800, height: 90 } } })
  })
  expect(highlight().style[0].width).toBe(56)
  expect(highlight().style[0].borderRadius).toBe(16)
  expect(highlight().style[2].transform).toEqual([{ translateX: 600 }])

  I18nManager.isRTL = true
  act(() => view.update(render(3)))
  expect(highlight().style[2].transform).toEqual([{ translateX: -600 }])
  I18nManager.isRTL = false
})

test.each([0, 1, 2, 3])('RTL highlight aligns with tab %i from the logical start', (index) => {
  const { AnimatedTabBar } = require('../../navigation/AnimatedTabBar')
  const { I18nManager } = require('react-native')
  I18nManager.isRTL = true
  try {
    act(() => {
      view = create(
        React.createElement(AnimatedTabBar, { state: { index, routes: [{}, {}, {}, {}] } })
      )
    })
    act(() => {
      view.root
        .findAllByType('View')
        .find((node) => node.props.onLayout)
        .props.onLayout({ nativeEvent: { layout: { width: 400, height: 72 } } })
    })
    const styles = view.root.findByType('AnimatedView').props.style
    const { start, width } = styles[0]
    const { translateX } = styles[2].transform[0]
    expect(start).toBe(22)
    expect(400 - start - width + translateX).toBe((3 - index) * 100 + 22)
  } finally {
    I18nManager.isRTL = false
  }
})
