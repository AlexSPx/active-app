jest.mock('expo-constants', () => ({ expoConfig: null }))
jest.mock('lucide-react-native', () => ({ MessageCircle: () => null }))
jest.mock('../../components/ui/icons', () => ({}))
jest.mock('../../components/ui/useCadenceColors', () => ({
  useCadenceColors: () => ({ foreground: '#2d2235' }),
}))
jest.mock('expo-router', () => {
  const React = require('react')
  const Tabs = ({ children, tabBar }) => React.createElement(React.Fragment, null, children, tabBar({}))
  Tabs.Screen = (props) => React.createElement('TabScreen', props)
  return {
    Tabs,
    Link: (props) => React.createElement('Link', props),
    Redirect: (props) => React.createElement('Redirect', props),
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
jest.mock('../../navigation/AnimatedTabBar', () => ({ AnimatedTabBar: () => null }))
jest.mock('../../navigation/TabHeader', () => ({ TabHeader: () => null }))

const React = require('react')
const { act, create } = require('react-test-renderer')
const Constants = require('expo-constants')
const { isCoachAvailable } = require('../../features/coach/availability')
const CoachRoute = require('../../app/coach').default
const TabLayout = require('../../app/(tabs)/_layout').default

afterEach(() => {
  Constants.expoConfig = null
  global.__DEV__ = true
})

function route() {
  let tree
  act(() => {
    tree = create(React.createElement(CoachRoute))
  })
  return tree
}

test('missing or unrecognized config disables the direct route without mounting coach', () => {
  for (const extra of [
    undefined,
    {},
    { coachAvailability: true },
    { coachAvailability: 'unknown' },
  ]) {
    Constants.expoConfig = extra ? { extra } : null
    expect(isCoachAvailable()).toBe(false)
    const tree = route()
    expect(tree.root.findByType('Redirect').props.href).toBe('/(tabs)')
    expect(tree.root.findAllByType('CoachScreen')).toHaveLength(0)
    act(() => tree.unmount())
  }
})

test('explicit development config opens the route only in a development runtime', () => {
  Constants.expoConfig = { extra: { coachAvailability: 'development' } }
  global.__DEV__ = true
  const enabled = route()
  expect(enabled.root.findAllByType('CoachScreen')).toHaveLength(1)
  act(() => enabled.unmount())
  global.__DEV__ = false
  const disabled = route()
  expect(disabled.root.findAllByType('CoachScreen')).toHaveLength(0)
  expect(disabled.root.findByType('Redirect').props.href).toBe('/(tabs)')
})

test('the promoted state is available in a production runtime', () => {
  Constants.expoConfig = { extra: { coachAvailability: 'promoted' } }
  global.__DEV__ = false
  expect(route().root.findAllByType('CoachScreen')).toHaveLength(1)
})

test.each([
  ['development', true, true],
  ['development', false, false],
  ['disabled', true, false],
  ['promoted', false, true],
])('Coach launcher for %s availability with __DEV__=%s', (availability, dev, visible) => {
  Constants.expoConfig = { extra: { coachAvailability: availability } }
  global.__DEV__ = dev
  let tree
  act(() => {
    tree = create(React.createElement(TabLayout))
  })
  const tabs = tree.root.findAllByType('TabScreen')
  expect(tabs.map((tab) => tab.props.name)).toEqual([
    'index', '(history)', '(workouts)', 'exercises',
  ])
  const links = tree.root.findAllByType('Link')
  expect(links.map((link) => link.props.href)).toEqual(visible ? ['/coach'] : [])
  if (visible) expect(links[0].props.children.props.accessibilityLabel).toBe('Open Coach')
  act(() => tree.unmount())
})
