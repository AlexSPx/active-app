const mockUser = { id: 'local:device', registrationCompleted: false }
const mockReplace = jest.fn()
const mockPush = jest.fn()
jest.mock('../../features/coach/runtime/modelManifest', () => ({
  ...jest.requireActual('../../features/coach/runtime/modelManifest'),
  progressionOnly: false,
}))
const mockBack = jest.fn()
const mockCanGoBack = jest.fn(() => true)
const mockUpdateUserProfile = jest.fn()

jest.mock('../../config/launchPolicy', () => ({
  ...jest.requireActual('../../config/launchPolicy'),
  isNativeOfflineLaunch: () => true,
}))

jest.mock('expo-router', () => {
  const React = require('react')
  return {
    useRouter: () => ({
      replace: mockReplace,
      push: mockPush,
      back: mockBack,
      canGoBack: mockCanGoBack,
    }),
    Link: ({ children }) => React.createElement(React.Fragment, null, children),
  }
})

jest.mock('../../stores/authStore', () => ({
  useAuthStore: () => ({ user: mockUser }),
}))

jest.mock('../../features/settings', () => ({
  useUpdateUser: () => ({
    updateUserProfile: mockUpdateUserProfile,
    isUpdating: false,
    error: null,
  }),
}))

jest.mock('@shopify/flash-list', () => {
  const React = require('react')
  return {
    FlashList: ({ data = [], renderItem, keyExtractor, ListEmptyComponent }) =>
      React.createElement(
        'FlashList',
        null,
        data.length
          ? data.map((item, index) =>
              React.createElement(
                React.Fragment,
                { key: keyExtractor ? keyExtractor(item, index) : index },
                renderItem({ item, index })
              )
            )
          : ListEmptyComponent
            ? typeof ListEmptyComponent === 'function'
              ? React.createElement(ListEmptyComponent)
              : ListEmptyComponent
            : null
      ),
  }
})

jest.mock('../../components/NotificationPermissions', () => ({
  __esModule: true,
  default: () => null,
}))

jest.mock('../../components/ui/Controls', () => {
  const React = require('react')
  return {
    Button: ({ children, ...props }) => React.createElement('Button', props, children),
    UiText: ({ children, ...props }) => React.createElement('UiText', props, children),
    Surface: ({ children, ...props }) => React.createElement('Surface', props, children),
    TextField: ({ id, ...props }) => React.createElement('TextField', { nativeID: id, ...props }),
    SegmentedSelection: (props) => React.createElement('SegmentedSelection', props),
  }
})

jest.mock('../../components/ui/icons', () => {
  const React = require('react')
  const icon = (name) => (props) => React.createElement(name, props)
  return {
    BarChart2: icon('BarChart2'),
    ChevronRight: icon('ChevronRight'),
    ShieldCheck: icon('ShieldCheck'),
    UserRound: icon('UserRound'),
    Bell: icon('Bell'),
    Calendar: icon('Calendar'),
    Check: icon('Check'),
    ChevronLeft: icon('ChevronLeft'),
    ChevronRight: icon('ChevronRight'),
    ScrollText: icon('ScrollText'),
    ShieldCheck: icon('ShieldCheck'),
    Clock: icon('Clock'),
    Clock3: icon('Clock3'),
    Dumbbell: icon('Dumbbell'),
    Plus: icon('Plus'),
    Ruler: icon('Ruler'),
    Weight: icon('Weight'),
  }
})

jest.mock('../../components/ui/useCadenceColors', () => ({
  useCadenceColors: () => ({
    accent: '#6b4f7b',
    onAccent: '#faf5fc',
    foreground: '#241e27',
    muted: '#77717b',
  }),
}))

jest.mock('../../components/WorkOSSignInButton', () => ({
  WorkOSSignInButton: () => null,
}))

jest.mock('../../components/feedback/FeedbackProvider', () => ({
  useFeedback: () => ({ show: jest.fn() }),
}))

jest.mock('lucide-react-native', () =>
  jest.requireActual(
    require.resolve('lucide-react-native').replace(/dist\/.*$/, 'dist/cjs/lucide-react-native.js')
  )
)

jest.mock('react-native-gesture-handler', () => {
  const React = require('react')
  const makePan = () => {
    const pan = {
      activeOffsetY: () => pan,
      failOffsetX: () => pan,
      activeOffsetX: () => pan,
      failOffsetY: () => pan,
      enabled: () => pan,
      onStart: () => pan,
      onUpdate: () => pan,
      onEnd: () => pan,
      onFinalize: () => pan,
    }
    return pan
  }
  return {
    Gesture: { Pan: makePan },
    GestureDetector: ({ children }) => children,
    GestureHandlerRootView: ({ children, ...props }) =>
      React.createElement('View', props, children),
  }
})

jest.mock('react-native-reanimated', () => {
  const React = require('react')
  const AnimatedView = (props) => React.createElement('AnimatedView', props, props.children)
  const transition = { duration: () => transition }
  return {
    __esModule: true,
    default: { View: AnimatedView, createAnimatedComponent: (Component) => Component },
    useSharedValue: (value) => React.useRef({ value }).current,
    useAnimatedStyle: (callback) => callback(),
    useReducedMotion: () => false,
    withSpring: (value, _config, cb) => {
      cb?.(true)
      return value
    },
    withTiming: (value, _config, cb) => {
      cb?.(true)
      return value
    },
    cancelAnimation: jest.fn(),
    runOnJS: (fn) => fn,
    interpolate: (_v, _in, out) => out[0],
    Extrapolation: { CLAMP: 'clamp' },
    Easing: { out: (e) => e, cubic: 'cubic' },
    FadeInDown: transition,
    FadeInLeft: transition,
    FadeInRight: transition,
    FadeInUp: transition,
    FadeOut: transition,
  }
})

jest.mock('expo-haptics', () => ({
  selectionAsync: jest.fn(),
  impactAsync: jest.fn(),
  notificationAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: 'light' },
  NotificationFeedbackType: { Success: 'success', Error: 'error' },
}))

const React = require('react')
const { act, create } = require('react-test-renderer')
const RegisterPage = require('../../app/welcome/register').default

beforeAll(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true
})

beforeEach(() => {
  mockReplace.mockReset()
  mockPush.mockReset()
  mockBack.mockReset()
  mockCanGoBack.mockReset().mockReturnValue(true)
  mockUpdateUserProfile.mockReset()
})

async function renderRegistration() {
  let root
  await act(async () => {
    root = create(React.createElement(RegisterPage))
  })
  return root
}

function findButton(root, label) {
  return root.root.findAllByType('Button').find((button) => button.props.children === label)
}

function findAccessibleButton(root, label) {
  return root.root
    .findAllByType('Button')
    .find((button) => button.props.accessibilityLabel === label)
}

function findField(root, label) {
  return root.root
    .findAllByType('TextField')
    .find((field) => field.props.accessibilityLabel === label)
}

function findText(root, text) {
  return root.root.findAllByType('UiText').find((node) => node.props.children === text)
}

async function proceed(root, count = 1) {
  for (let i = 0; i < count; i++)
    await act(async () => findButton(root, 'Continue').props.onPress())
}

test('the local profile agreement is required before training preferences', async () => {
  const root = await renderRegistration()

  expect(findText(root, 'Your local profile')).toBeTruthy()
  const continueButton = findButton(root, 'Continue')
  expect(continueButton.props.disabled).toBe(true)

  await act(async () => continueButton.props.onPress())
  expect(findText(root, 'Your local profile')).toBeTruthy()
  expect(mockUpdateUserProfile).not.toHaveBeenCalled()

  const agreement = root.root.findByProps({
    accessibilityLabel: 'I agree to the Terms of Service and Privacy Policy.',
  })
  expect(agreement.props.accessibilityRole).toBe('checkbox')
  expect(agreement.props['aria-checked']).toBe(false)
  expect(findText(root, 'Terms of Service')).toBeTruthy()
  expect(findText(root, 'Privacy Policy')).toBeTruthy()
  await act(async () => agreement.props.onPress())
  expect(findButton(root, 'Continue').props.disabled).toBe(false)

  await act(async () => findButton(root, 'Continue').props.onPress())
  expect(findText(root, 'Where do you train?')).toBeTruthy()
  await act(async () => root.unmount())
})

test('personal details survive navigation and retry without writing measurements', async () => {
  mockUpdateUserProfile
    .mockResolvedValueOnce(null)
    .mockResolvedValueOnce({ id: 'local:device', registrationCompleted: true })
  const root = await renderRegistration()
  await act(async () =>
    root.root
      .findByProps({ accessibilityLabel: 'I agree to the Terms of Service and Privacy Policy.' })
      .props.onPress()
  )
  await proceed(root, 2)
  expect(findText(root, 'About you')).toBeTruthy()
  await act(async () => findField(root, 'First name').props.onChangeText('Ava'))
  await proceed(root)
  expect(findText(root, 'Between sets')).toBeTruthy()
  await act(async () => findAccessibleButton(root, 'Back to Personal details').props.onPress())
  expect(findField(root, 'First name').props.value).toBe('Ava')
  await proceed(root, 2)
  expect(findText(root, 'Rest alerts and reminders')).toBeTruthy()
  await proceed(root)
  await act(async () => findButton(root, 'Not now').props.onPress())
  expect(mockReplace).not.toHaveBeenCalled()
  expect(
    root.root
      .findAllByType('UiText')
      .some((node) => String(node.props.children).includes('Your profile could not be saved'))
  ).toBe(true)
  await act(async () => findButton(root, 'Not now').props.onPress())
  const [update, preferences] = mockUpdateUserProfile.mock.calls[1]
  expect(update.firstName).toBe('Ava')
  expect(update).not.toHaveProperty('measurements')
  expect(preferences).not.toHaveProperty('bodyWeightUnit')
  expect(mockReplace).toHaveBeenCalledWith('/(tabs)')
  await act(async () => root.unmount())
})

test.each(['Set up Coach', 'Not now'])(
  'training choices personalize the optional Coach step and respect %s',
  async (action) => {
    mockUpdateUserProfile.mockResolvedValue({ id: 'local:device', registrationCompleted: true })
    const root = await renderRegistration()
    const select = async (label) =>
      act(async () => root.root.findByProps({ accessibilityLabel: label }).props.onPress())
    await select('I agree to the Terms of Service and Privacy Policy.')
    await proceed(root)
    expect(findText(root, 'Where do you train?')).toBeTruthy()
    await select('Home')
    await select('Dumbbells')
    expect(
      root.root.findByProps({ accessibilityLabel: 'Dumbbells' }).findAllByType('Check')
    ).toHaveLength(1)
    await proceed(root)
    expect(findText(root, 'About you')).toBeTruthy()
    await proceed(root)
    await select('120 s')
    await act(async () =>
      root.root.findByProps({ accessibilityLabel: 'Reps in reserve' }).props.onValueChange(true)
    )
    await proceed(root, 2)
    expect(findText(root, 'Meet your AI Coach')).toBeTruthy()
    expect(
      root.root
        .findAllByType('UiText')
        .some((node) =>
          String(node.props.children).includes('Build me a workout at home using dumbbells')
        )
    ).toBe(true)
    expect(mockUpdateUserProfile).not.toHaveBeenCalled()
    await act(async () => findButton(root, action).props.onPress())
    expect(mockUpdateUserProfile.mock.calls[0][1]).toMatchObject({
      trainingPreferences: {
        goals: [],
        experience: null,
        place: 'Home',
        equipment: ['Dumbbells'],
        duration: null,
        days: [],
      },
      showRir: true,
      restTimerEnabled: true,
      restTimerDefaultSeconds: 120,
    })
    expect(mockReplace).toHaveBeenCalledWith('/(tabs)')
    if (action === 'Set up Coach') expect(mockPush).toHaveBeenCalledWith('/coach')
    else expect(mockPush).not.toHaveBeenCalled()
    await act(async () => root.unmount())
  }
)

test('Android hardware back navigates to the previous step instead of exiting', async () => {
  const { BackHandler, Platform } = require('react-native')
  const originalOs = Platform.OS
  const listeners = []
  const originalAdd = BackHandler.addEventListener
  Platform.OS = 'android'
  BackHandler.addEventListener = jest.fn((event, handler) => {
    listeners.push(handler)
    return { remove: jest.fn() }
  })

  try {
    const root = await renderRegistration()
    expect(listeners).toHaveLength(1)

    // On step 0, hardware back should let navigation exit
    let handledOnFirstStep
    await act(async () => {
      handledOnFirstStep = listeners[0]()
    })
    expect(handledOnFirstStep).toBe(false)

    await act(async () =>
      root.root
        .findByProps({ accessibilityLabel: 'I agree to the Terms of Service and Privacy Policy.' })
        .props.onPress()
    )
    await proceed(root)
    expect(findText(root, 'Where do you train?')).toBeTruthy()

    // On step 1, hardware back should move to step 0 and consume the event
    let handled
    await act(async () => {
      handled = listeners[0]()
    })
    expect(handled).toBe(true)
    expect(findText(root, 'Your local profile')).toBeTruthy()
    await act(async () => root.unmount())
  } finally {
    Platform.OS = originalOs
    BackHandler.addEventListener = originalAdd
  }
})

test('suggestedWorkout formats equipment lists, bodyweight, and flexible locations naturally', () => {
  const {
    emptyTrainingPreferences,
    suggestedWorkout,
  } = require('../../features/settings/trainingPreferences')

  expect(suggestedWorkout(emptyTrainingPreferences())).toBe('Build me a full-body workout')
  expect(suggestedWorkout({ ...emptyTrainingPreferences(), place: 'It varies' })).toBe(
    'Build me a flexible workout'
  )
  expect(
    suggestedWorkout({ ...emptyTrainingPreferences(), place: 'Home', equipment: ['Bodyweight'] })
  ).toBe('Build me a bodyweight workout at home')
  expect(
    suggestedWorkout({
      ...emptyTrainingPreferences(),
      place: 'Home',
      equipment: ['Dumbbells', 'Kettlebells', 'Bodyweight'],
    })
  ).toBe('Build me a workout at home using dumbbells, kettlebells, and bodyweight exercises')
})

test('quick profile setup requires agreement and does not invent measurements', async () => {
  mockUpdateUserProfile.mockResolvedValue({ id: 'local:device', registrationCompleted: true })
  const root = await renderRegistration()
  const quick = () => findButton(root, 'Start now · set details and reminders later')
  expect(quick().props.disabled).toBe(true)
  await act(async () => quick().props.onPress())
  expect(mockUpdateUserProfile).not.toHaveBeenCalled()
  const consent = root.root.findByProps({
    accessibilityLabel: 'I agree to the Terms of Service and Privacy Policy.',
  })
  await act(async () => consent.props.onPress())
  await act(async () => quick().props.onPress())
  expect(mockUpdateUserProfile.mock.calls[0][0]).toMatchObject({
    measurements: { weightKg: null, heightCm: null },
    registrationCompleted: true,
  })
  expect(mockReplace).toHaveBeenCalledWith('/(tabs)')
  await act(async () => root.unmount())
})
