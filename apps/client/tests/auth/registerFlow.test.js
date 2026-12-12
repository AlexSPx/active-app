const mockUser = { id: 'local:device', registrationCompleted: false }
const mockPush = jest.fn()
const mockReplace = jest.fn()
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
      push: mockPush,
      replace: mockReplace,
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
    Bell: icon('Bell'),
    Calendar: icon('Calendar'),
    Check: icon('Check'),
    ChevronLeft: icon('ChevronLeft'),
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

jest.mock('react-native-reanimated', () => {
  const React = require('react')
  const AnimatedView = (props) => React.createElement('AnimatedView', props, props.children)
  const transition = { duration: () => transition }
  return {
    __esModule: true,
    default: { View: AnimatedView },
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

test('the local profile agreement is required before personal details', async () => {
  const root = await renderRegistration()

  expect(findText(root, 'Your local profile.')).toBeTruthy()
  const continueButton = findButton(root, 'Continue')
  expect(continueButton.props.disabled).toBe(true)

  await act(async () => continueButton.props.onPress())
  expect(findText(root, 'Your local profile.')).toBeTruthy()
  expect(mockUpdateUserProfile).not.toHaveBeenCalled()

  const agreement = root.root.findByProps({
    accessibilityLabel: 'I agree to the Terms of Service and Privacy Policy.',
  })
  expect(agreement.props.accessibilityRole).toBe('checkbox')
  await act(async () => agreement.props.onPress())
  expect(findButton(root, 'Continue').props.disabled).toBe(false)

  await act(async () => findButton(root, 'Continue').props.onPress())
  expect(findText(root, 'About you.')).toBeTruthy()
  await act(async () => root.unmount())
})

test('values and unit conversion survive back and forward, including a failed save', async () => {
  mockUpdateUserProfile
    .mockResolvedValueOnce(null)
    .mockResolvedValueOnce({ id: 'local:device', registrationCompleted: true })
  const root = await renderRegistration()

  const agreement = root.root.findByProps({
    accessibilityLabel: 'I agree to the Terms of Service and Privacy Policy.',
  })
  await act(async () => agreement.props.onPress())
  await act(async () => findButton(root, 'Continue').props.onPress())

  await act(async () => findField(root, 'Username').props.onChangeText('cadence'))
  await act(async () => findField(root, 'First name').props.onChangeText('Ava'))
  await act(async () => findField(root, 'Last name').props.onChangeText('Stone'))
  await act(async () => findButton(root, 'Continue').props.onPress())

  expect(findText(root, 'Your starting point.')).toBeTruthy()
  expect(findField(root, 'Weight').props.value).toBe('70')
  expect(findField(root, 'Height').props.value).toBe('170')

  await act(async () => findAccessibleButton(root, 'Increase weight').props.onPress())
  expect(findField(root, 'Weight').props.value).toBe('70.5')
  await act(async () => findAccessibleButton(root, 'Decrease weight').props.onPress())
  expect(findField(root, 'Weight').props.value).toBe('70')
  await act(async () => findAccessibleButton(root, 'Increase height').props.onPress())
  expect(findField(root, 'Height').props.value).toBe('171')
  await act(async () => findAccessibleButton(root, 'Decrease height').props.onPress())
  expect(findField(root, 'Height').props.value).toBe('170')

  const weightUnits = root.root.findByProps({
    accessibilityRole: 'radio',
    accessibilityLabel: 'lb',
  })
  await act(async () => weightUnits.props.onPress())
  expect(findField(root, 'Weight').props.value).toBe('154.3')
  await act(async () => findAccessibleButton(root, 'Increase weight').props.onPress())
  expect(findField(root, 'Weight').props.value).toBe('155.3')
  await act(async () => findAccessibleButton(root, 'Decrease weight').props.onPress())
  expect(findField(root, 'Weight').props.value).toBe('154.3')
  await act(async () => findField(root, 'Weight').props.onChangeText('999'))
  await act(async () => findButton(root, 'Continue').props.onPress())
  expect(findText(root, 'Your starting point.')).toBeTruthy()
  await act(async () => findField(root, 'Weight').props.onChangeText(''))
  await act(async () => findField(root, 'Height').props.onChangeText(''))
  await act(async () => findButton(root, 'Continue').props.onPress())
  expect(findText(root, 'A timely reminder.')).toBeTruthy()
  await act(async () => findAccessibleButton(root, 'Back to Body measurements').props.onPress())
  expect(findField(root, 'Weight').props.value).toBe('')
  expect(findField(root, 'Height').props.value).toBe('')
  await act(async () => findField(root, 'Weight').props.onChangeText('176'))
  await act(async () => findField(root, 'Height').props.onChangeText('180'))

  await act(async () => findButton(root, 'Continue').props.onPress())
  expect(findText(root, 'A timely reminder.')).toBeTruthy()

  await act(async () => findAccessibleButton(root, 'Back to Body measurements').props.onPress())
  expect(findField(root, 'Weight').props.value).toBe('176')
  expect(findField(root, 'Height').props.value).toBe('180')
  await act(async () => findAccessibleButton(root, 'Back to Personal details').props.onPress())
  expect(findField(root, 'Username').props.value).toBe('cadence')
  expect(findField(root, 'First name').props.value).toBe('Ava')
  await act(async () => findButton(root, 'Continue').props.onPress())
  await act(async () => findButton(root, 'Continue').props.onPress())

  await act(async () => findButton(root, 'Finish setup').props.onPress())
  expect(mockUpdateUserProfile).toHaveBeenCalledTimes(1)
  const [update, preferences] = mockUpdateUserProfile.mock.calls[0]
  expect(update).toMatchObject({
    username: 'cadence',
    firstName: 'Ava',
    lastName: 'Stone',
    measurements: { weightKg: 176 / 2.2046226218, heightCm: 180 },
    registrationCompleted: true,
  })
  expect(preferences).toEqual({ bodyWeightUnit: 'lb', heightUnit: 'cm' })
  expect(mockReplace).not.toHaveBeenCalled()
  expect(
    root.root
      .findAllByType('UiText')
      .some((node) => String(node.props.children).includes('Your profile could not be saved'))
  ).toBe(true)

  await act(async () => findAccessibleButton(root, 'Back to Body measurements').props.onPress())
  expect(findField(root, 'Weight').props.value).toBe('176')
  expect(findField(root, 'Height').props.value).toBe('180')

  await act(async () => findField(root, 'Weight').props.onChangeText(''))
  await act(async () => findField(root, 'Height').props.onChangeText(''))
  await act(async () => findButton(root, 'Continue').props.onPress())
  expect(findText(root, 'A timely reminder.')).toBeTruthy()
  await act(async () => findButton(root, 'Finish setup').props.onPress())

  expect(mockUpdateUserProfile).toHaveBeenCalledTimes(2)
  const [optionalUpdate, optionalPreferences] = mockUpdateUserProfile.mock.calls[1]
  expect(optionalUpdate).toMatchObject({
    measurements: { weightKg: null, heightCm: null },
    registrationCompleted: true,
  })
  expect(optionalPreferences).toEqual({ bodyWeightUnit: 'lb', heightUnit: 'cm' })
  expect(mockReplace).toHaveBeenCalledWith('/(tabs)')
  await act(async () => root.unmount())
})

test('Skip clears both measurements and advances to notifications', async () => {
  mockUpdateUserProfile.mockResolvedValue({ id: 'local:device', registrationCompleted: true })
  const root = await renderRegistration()

  const agreement = root.root.findByProps({
    accessibilityLabel: 'I agree to the Terms of Service and Privacy Policy.',
  })
  await act(async () => agreement.props.onPress())
  await act(async () => findButton(root, 'Continue').props.onPress())
  await act(async () => findField(root, 'Username').props.onChangeText('cadence'))
  await act(async () => findField(root, 'First name').props.onChangeText('Ava'))
  await act(async () => findField(root, 'Last name').props.onChangeText('Stone'))
  await act(async () => findButton(root, 'Continue').props.onPress())
  await act(async () => findField(root, 'Weight').props.onChangeText('80'))
  await act(async () => findField(root, 'Height').props.onChangeText('180'))

  await act(async () => findAccessibleButton(root, 'Skip measurements').props.onPress())
  expect(findText(root, 'A timely reminder.')).toBeTruthy()
  await act(async () => findButton(root, 'Finish setup').props.onPress())

  const [update] = mockUpdateUserProfile.mock.calls[0]
  expect(update.measurements).toEqual({ weightKg: null, heightCm: null })
  expect(mockReplace).toHaveBeenCalledWith('/(tabs)')
  await act(async () => root.unmount())
})

test('welcome introduces training benefits and opens registration', async () => {
  const Welcome = require('../../app/welcome').default
  let root
  await act(async () => {
    root = create(React.createElement(Welcome))
  })
  expect(findText(root, 'Plan your training')).toBeTruthy()
  expect(
    findText(root, 'Your workouts, your routine, and your progress along the way.')
  ).toBeUndefined()
  await act(async () => findAccessibleButton(root, 'Get started').props.onPress())
  expect(mockPush).toHaveBeenCalledWith('/welcome/register')
  await act(async () => root.unmount())
})

test('explains device storage and backup before consent and returns to welcome', async () => {
  const root = await renderRegistration()
  const copy = root.root
    .findAllByType('UiText')
    .map((node) => node.props.children)
    .join(' ')
  expect(copy).toMatch(/on this device/)
  expect(copy).toMatch(/uninstall/i)
  expect(copy).toContain('Settings > Backup and restore')
  expect(copy).not.toContain('Your training, in one place')
  expect(copy).not.toContain('A record of every session')
  await act(async () => findAccessibleButton(root, 'Back to Welcome').props.onPress())
  expect(mockBack).toHaveBeenCalledTimes(1)
  await act(async () => root.unmount())
})

test('can finish with blank names, skipped measurements and no permissions', async () => {
  mockUpdateUserProfile.mockResolvedValue({ ...mockUser, registrationCompleted: true })
  const root = await renderRegistration()
  const checkbox = root.root.findByProps({ accessibilityRole: 'checkbox' })
  expect(checkbox.props.accessibilityState.checked).toBe(false)
  await act(async () => checkbox.props.onPress())
  await act(async () => findButton(root, 'Continue').props.onPress())
  await act(async () => findButton(root, 'Continue').props.onPress())
  await act(async () => findAccessibleButton(root, 'Skip measurements').props.onPress())
  await act(async () => findButton(root, 'Finish setup').props.onPress())
  expect(mockUpdateUserProfile.mock.calls[0][0].measurements).toEqual({
    weightKg: null,
    heightCm: null,
  })
  expect(mockReplace).toHaveBeenCalledWith('/(tabs)')
  await act(async () => root.unmount())
})

jest.mock('../../lib/hooks/useRepository', () => {
  const { LegalRepository } = require('../../lib/repositories/LegalRepository')
  const repository = new LegalRepository()
  return { useLegalRepository: () => repository }
})

jest.mock('../../components/ui/MarkdownDisplay', () => ({
  MarkdownDisplay: (props) => require('react').createElement('Markdown', props),
}))

test.each([
  [
    'Terms of Service',
    '/legal/terms-of-service',
    require('../../app/legal/terms-of-service').default,
    '# Terms & Conditions',
  ],
  [
    'Privacy Policy',
    '/legal/privacy-policy',
    require('../../app/legal/privacy-policy').default,
    '# Privacy Policy',
  ],
])('%s opens bundled content offline before consent', async (label, href, Screen, heading) => {
  const { QueryClient, QueryClientProvider, onlineManager } = require('@tanstack/react-query')
  const { Link } = require('expo-router')
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  })
  const wasOnline = onlineManager.isOnline()
  onlineManager.setOnline(false)
  const root = await renderRegistration()
  let page
  try {
    const link = root.root.findAllByType(Link).find((node) => node.props.href === href)
    expect(link.findByProps({ children: label })).toBeTruthy()
    await act(async () => {
      page = create(
        React.createElement(QueryClientProvider, { client }, React.createElement(Screen))
      )
    })
    await act(async () => new Promise((resolve) => setTimeout(resolve, 0)))
    expect(page.root.findByType('Markdown').props.content).toContain(heading)
    expect(findButton(root, 'Continue').props.disabled).toBe(true)
  } finally {
    await act(async () => {
      page?.unmount()
      root.unmount()
    })
    client.clear()
    onlineManager.setOnline(wasOnline)
  }
})
