jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: { View: require('react-native').View },
  useReducedMotion: () => true,
  useAnimatedStyle: (callback) => callback(),
  useSharedValue: (value) => require('react').useRef({ value }).current,
}))
jest.mock('../../features/workout-session/hooks/useSessionClock', () => ({
  ...jest.requireActual('../../features/workout-session/hooks/useSessionClock'),
  useSessionClock: () => 1000,
}))
jest.mock('../../components/ui/icons', () => ({ ChevronDown: 'ChevronDown', Timer: 'Timer' }))
jest.mock('../../components/ui/Controls', () => ({ UiText: 'Text' }))
jest.mock('../../components/ui/useCadenceColors', () => ({
  useCadenceColors: () => ({ onFeatured: '#193e37', trend: '#195d48' }),
}))
jest.mock('../../utils/haptics', () => ({ haptics: { selection: jest.fn(), light: jest.fn() } }))
const React = require('react')
const { act, create } = require('react-test-renderer')
const { RestTimerOverlay } = require('../../features/workout-session/components/RestTimerOverlay')

test('rest bar expands to show remaining time and supports extending and skipping', async () => {
  const props = {
    active: true,
    deadlineMs: 46000,
    total: 90,
    nextStepText: 'Next · Squat',
    onSkip: jest.fn(),
    onExtend: jest.fn(),
    onFinish: jest.fn(),
  }
  let tree
  const render = () => React.createElement(RestTimerOverlay, props)
  try {
    await act(async () => {
      tree = create(render())
    })
    const press = (accessibilityLabel) =>
      act(async () => tree.root.findByProps({ accessibilityLabel }).props.onPress())
    expect(tree.root.findAllByProps({ accessibilityRole: 'progressbar' })).toHaveLength(0)
    await press('Rest 00:45, expand controls')
    const percent = () =>
      tree.root.findByProps({ accessibilityRole: 'progressbar' }).props.accessibilityValue.now
    expect(percent()).toBe(50)
    await press('Extend rest timer by 15 seconds')
    expect(props.onExtend).toHaveBeenCalledTimes(1)
    props.deadlineMs += 15000
    await act(async () => tree.update(render()))
    expect(percent()).toBe(67)
    await press('Skip rest timer')
    expect(props.onSkip).toHaveBeenCalledTimes(1)
    props.deadlineMs = 1000
    await act(async () => tree.update(render()))
    expect(props.onFinish).toHaveBeenCalledTimes(1)
    expect(tree.toJSON()).toBeNull()
  } finally {
    await act(async () => tree?.unmount())
  }
})
