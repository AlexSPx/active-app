const mockUser = { id: 'local:device', registrationCompleted: false }
const mockReplace = jest.fn()
const mockPush = jest.fn()
jest.mock('../../../../coach/src/runtime/modelManifest', () => ({
  ...jest.requireActual('../../../../coach/src/runtime/modelManifest'),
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
    useLocalSearchParams: () => ({ kind: 'routine' }),
    useRouter: () => ({
      replace: mockReplace,
      canDismiss: () => true,
      dismissAll: mockDismissAll,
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
    CalendarCheck: icon('CalendarCheck'),
    Check: icon('Check'),
    ScrollText: icon('ScrollText'),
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

jest.mock('lucide-react-native', () => ({ Sparkles: () => null }))
jest.mock('../../features/onboarding/components/SetupArt', () => ({ SetupArt: () => null }))
const mockDismissAll = jest.fn()
const React = require('react')
const { act, create } = require('react-test-renderer')
const RegisterPage = require('../../app/welcome').default
const Notifications = require('../../app/onboarding/notifications').default
const Brief = require('../../app/onboarding/coach').default
const FirstPlan = require('../../app/onboarding').default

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

test('local first launch requires consent, retries a failed save and leaves measurements alone', async () => {
  mockUpdateUserProfile
    .mockResolvedValueOnce(null)
    .mockResolvedValueOnce({ ...mockUser, registrationCompleted: true })
  const root = await renderRegistration()
  const next = () => findButton(root, 'Continue')
  expect(next().props.disabled).toBe(true)
  await act(async () => next().props.onPress())
  expect(mockUpdateUserProfile).not.toHaveBeenCalled()
  const check = root.root.findByProps({
    accessibilityLabel: 'I agree to the Terms of Service and Privacy Policy.',
  })
  await act(async () => check.props.onPress())
  expect(next().props.disabled).toBe(false)
  await act(async () => next().props.onPress())
  expect(root.root.findByProps({ accessibilityRole: 'alert' })).toBeTruthy()
  await act(async () => next().props.onPress())
  expect(mockUpdateUserProfile).toHaveBeenCalledTimes(2)
  expect(mockUpdateUserProfile.mock.calls[1][0]).toMatchObject({
    registrationCompleted: true,
    notificationFrequency: 0,
  })
  expect(mockUpdateUserProfile.mock.calls[1][0]).not.toHaveProperty('measurements')
  await act(async () => root.unmount())
})

test('setup sends each plan type to its editor or Coach and lets people skip to notifications', async () => {
  let root
  await act(async () => {
    root = create(React.createElement(FirstPlan))
  })
  const manual = () => findButton(root, 'Build it myself').props.onPress()
  await act(async () => manual())
  expect(mockPush).toHaveBeenCalledWith({
    pathname: '/workouts/new',
    params: { returnTo: 'onboarding' },
  })
  await act(async () => root.root.findByProps({ accessibilityLabel: 'Routine' }).props.onPress())
  await act(async () => manual())
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/routines/new', params: { onboarding: '1' } })
  const coach = root.root
    .findAllByType('Button')
    .find((b) => b.findAllByType('UiText').some((n) => n.props.children === 'Build with AI Coach'))
  await act(async () => coach.props.onPress())
  expect(mockPush).toHaveBeenCalledWith({
    pathname: '/onboarding/coach',
    params: { kind: 'routine' },
  })
  await act(async () => findButton(root, 'Skip').props.onPress())
  expect(mockReplace).toHaveBeenCalledWith('/onboarding/notifications')
  await act(async () => root.unmount())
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

test('Coach receives an editable brief and notification opt-out clears the onboarding stack', async () => {
  let root
  await act(async () => {
    root = create(React.createElement(Brief))
  })
  await act(async () => findButton(root, 'Open Coach').props.onPress())
  expect(mockPush).toHaveBeenCalledWith({
    pathname: '/coach',
    params: {
      setupPrompt: expect.stringMatching(/weekly routine with 3 workouts.*30 min.*bodyweight/),
    },
  })
  await act(async () => root.update(React.createElement(Notifications)))
  await act(async () => findButton(root, 'Not now').props.onPress())
  expect(mockDismissAll).toHaveBeenCalled()
  expect(mockReplace).toHaveBeenCalledWith('/(tabs)')
  expect(mockUpdateUserProfile).not.toHaveBeenCalled()
  await act(async () => root.unmount())
})
