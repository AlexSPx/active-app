jest.mock('../../navigation/DockBackdrop', () => ({ DockBackdrop: () => null }))
jest.mock('expo-image', () => ({ Image: 'Image' }))
jest.mock('react-native', () => {
  const ReactNative = jest.requireActual('react-native')
  ReactNative.Platform.OS = 'ios'
  return ReactNative
})
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ left: 0, right: 0 }),
}))
jest.mock('lucide-react-native', () => ({ MessageCircle: () => null }))
jest.mock('../../components/ui/icons', () => ({}))
jest.mock('../../components/ui/useCadenceColors', () => ({
  useCadenceColors: () => ({ foreground: '#2d2235', background: '#fcf9fd' }),
}))
jest.mock('expo-router', () => {
  const React = require('react')
  const Tabs = ({ children, tabBar }) =>
    React.createElement(React.Fragment, null, children, tabBar({}))
  Tabs.Screen = (props) => React.createElement('TabScreen', props)
  return {
    Tabs,
    Link: (props) => React.createElement('Link', props),
    usePathname: () => '/',
    useLocalSearchParams: () => ({}),
    useFocusEffect: jest.fn(),
    useRouter: () => ({ push: jest.fn() }),
  }
})
jest.mock('../../features/coach/components/CoachScreen', () => {
  const React = require('react')
  return { CoachScreen: () => React.createElement('CoachScreen') }
})

jest.mock('../../features/workout-session', () => ({ RunningWorkoutStrip: () => null }))
jest.mock('../../features/workout-session/stores/runningWorkoutStore', () => ({
  useRunningWorkoutStore: () => false,
}))
jest.mock('../../navigation/useDockGlass', () => ({ useDockGlass: () => undefined }))
jest.mock('../../navigation/AnimatedTabBar', () => ({ AnimatedTabBar: () => null }))
jest.mock('../../navigation/TabHeader', () => ({ TabHeader: () => null }))

const React = require('react')
const { act, create } = require('react-test-renderer')
const CoachRoute = require('../../app/coach').default
const TabLayout = require('../../app/(tabs)/_layout').default

test('the direct Coach route mounts the screen', () => {
  let tree
  act(() => {
    tree = create(React.createElement(CoachRoute))
  })
  expect(tree.root.findAllByType('CoachScreen')).toHaveLength(1)
  act(() => tree.unmount())
})

test('the Coach launcher is available from the tab bar', () => {
  let tree
  act(() => {
    tree = create(React.createElement(TabLayout))
  })
  const tabs = tree.root.findAllByType('TabScreen')
  expect(tabs.map((tab) => tab.props.name)).toEqual([
    'index',
    '(history)',
    '(workouts)',
    'exercises',
  ])
  const links = tree.root.findAllByType('Link')
  expect(links.map((link) => link.props.href)).toEqual(['/coach'])
  expect(links[0].props.children.props.accessibilityLabel).toBe('Open Coach')
  act(() => tree.unmount())
})
