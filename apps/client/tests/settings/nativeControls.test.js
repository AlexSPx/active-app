const React = require('react')
const { create, act } = require('react-test-renderer')

jest.mock('@expo/ui/swift-ui', () => ({
  Button: 'NativeButton',
  HStack: 'HStack',
  Image: 'Image',
  Label: 'Label',
  Spacer: 'Spacer',
  VStack: 'VStack',
  Form: 'Form',
  Host: 'Host',
  Section: 'Section',
  Picker: 'Picker',
  Toggle: 'Toggle',
  Text: 'Text',
  BottomSheet: 'BottomSheet',
  Group: 'Group',
  RNHostView: 'RNHostView',
}))
jest.mock('@expo/ui/swift-ui/modifiers', () => ({
  accessibilityLabel: jest.fn(),
  font: jest.fn(),
  foregroundStyle: jest.fn(),
  tag: (value) => value,
  disabled: (value) => ({ disabled: value }),
  pickerStyle: (value) => value,
  scrollContentBackground: jest.fn(),
  presentationDragIndicator: jest.fn(),
  presentationDetents: (values) => values,
}))
jest.mock('uniwind', () => ({ useUniwind: () => ({ theme: 'material-dark' }) }))
const mockPush = jest.fn()
const mockStartupPlan = jest.fn()
jest.mock('expo-application', () => ({ nativeApplicationVersion: '1.0' }))
jest.mock('expo-constants', () => ({}))
jest.mock('../../contexts/AuthContext', () => ({ useAuth: () => ({}) }))
jest.mock('../../features/launch/launchFacade', () => ({
  launchFacade: {
    auth: { getStartupPlan: () => mockStartupPlan() },
    settings: {
      menuAccount: () => ({ name: 'Active', accessibilityLabel: 'Profile' }),
      profileRoute: () => '/settings/profile',
    },
  },
}))
jest.mock('../../features/settings/stores/settingsStore', () => ({
  useSettingsStore: (select) =>
    select({ timeZone: 'Europe/Sofia', restTimerEnabled: true, restTimerDefaultSeconds: 90 }),
}))
jest.mock('../../features/settings/appearance/palettes', () => ({ materialVariants: [] }))
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush }),
  Stack: { Screen: 'StackScreen' },
}))
jest.mock('../../components/ui/useCadenceColors', () => ({ useCadenceColors: () => ({}) }))
jest.mock('../../features/settings', () => ({ useSettingsStore: jest.fn() }))
jest.mock('../../components/ui/Controls', () => ({ Button: 'Button', UiText: 'UiText' }))
jest.mock('react-native', () => ({ View: 'View' }))

const { useSettingsStore } = require('../../features/settings')
const RestTimer = require('../../app/settings/rest-timer.ios').default
const Logging = require('../../app/settings/workout-logging.ios').default
const { WorkoutTabs } = require('../../navigation/WorkoutTabs.ios')
const { RoutineSheet } = require('../../features/routines/components/RoutineSheet.ios')
let view
function render(component, props) {
  act(() => {
    view = create(React.createElement(component, props))
  })
  return view.root
}
afterEach(() => act(() => view.unmount()))

test('rest settings prevent a zero timer and preserve second precision', () => {
  const save = jest.fn()
  const settings = {
    restTimerEnabled: true,
    restTimerDefaultSeconds: 60,
    setRestTimerDefaultSeconds: save,
  }
  useSettingsStore.mockReturnValue(settings)
  const root = render(RestTimer)
  expect(root.findByType('Host').props.colorScheme).toBe('dark')
  const picker = (label) => root.findByProps({ label }).props
  picker('Minutes').onSelectionChange(0)
  expect(save).toHaveBeenCalledWith(1)
  settings.restTimerDefaultSeconds = 1
  act(() => view.update(React.createElement(RestTimer)))
  expect(picker('Seconds').children[0].props.modifiers).toEqual([1])
  settings.restTimerDefaultSeconds = 59 * 60
  act(() => view.update(React.createElement(RestTimer)))
  picker('Seconds').onSelectionChange(59)
  expect(save).toHaveBeenCalledWith(3599)
  picker('Presets').onSelectionChange(90)
  expect(save).toHaveBeenCalledWith(90)
})

test('RIR toggle writes the existing workout logging preference', () => {
  const setShowRir = jest.fn()
  useSettingsStore.mockImplementation((select) => select({ showRir: false, setShowRir }))
  render(Logging).findByType('Toggle').props.onIsOnChange(true)
  expect(setShowRir).toHaveBeenCalledWith(true)
})

test('library picker only navigates on a change of destination', () => {
  const onSelect = jest.fn()
  const picker = render(WorkoutTabs, { current: 'Workouts', onSelect }).findByType('Picker')
  expect(picker.props.modifiers).toEqual(['segmented'])
  picker.props.onSelectionChange('Workouts')
  picker.props.onSelectionChange('Routines')
  expect(onSelect).toHaveBeenCalledTimes(1)
  expect(onSelect).toHaveBeenCalledWith('Routines')
})

test('routine sheet can expand and reports swipe dismissal separately from completion', () => {
  const onOpenChange = jest.fn()
  const onClosed = jest.fn()
  const root = render(RoutineSheet, { open: true, snapPoints: [84], onOpenChange, onClosed })
  expect(root.findByType('Group').props.modifiers).toContainEqual([{ fraction: 0.84 }, 'large'])
  const sheet = root.findByType('BottomSheet')
  sheet.props.onIsPresentedChange(false)
  expect(onOpenChange).toHaveBeenCalledWith(false)
  expect(onClosed).not.toHaveBeenCalled()
  sheet.props.onDismiss()
  expect(onClosed).toHaveBeenCalledTimes(1)
})

test.each([true, false])('Settings preserves profile-specific destinations (local=%s)', (local) => {
  mockStartupPlan.mockReturnValue({ kind: local ? 'local-profile' : 'account' })
  const root = render(require('../../app/settings/index.ios').default)
  const labels = root.findAllByType('Label').map((item) => item.props.title)
  expect(labels.includes('Time zone')).toBe(!local)
  expect(labels.includes('Backup and restore')).toBe(local)
  expect(labels.includes('Data on this device')).toBe(local)
  const timer = root
    .findAllByType('NativeButton')
    .find((button) => button.findAllByProps({ title: 'Rest timer' }).length)
  timer.props.onPress()
  expect(mockPush).toHaveBeenCalledWith('/settings/rest-timer')
})
