jest.mock('../../components/ui/Controls', () => {
  const React = require('react')
  return {
    Button: ({ children, ...props }) =>
      React.createElement(
        'Button',
        props,
        typeof children === 'string' ? React.createElement('Text', null, children) : children
      ),
    UiText: ({ children, ...props }) => React.createElement('Text', props, children),
  }
})
jest.mock('../../components/ui/ActionMenu', () => {
  const React = require('react')
  return {
    ActionMenu: ({ label, actions }) =>
      React.createElement(
        'ActionMenu',
        { accessibilityLabel: label, actions },
        actions.map((action) =>
          React.createElement(
            'Button',
            {
              key: action.label,
              accessibilityLabel: `${label}: ${action.label}`,
              disabled: action.disabled,
              onPress: action.onPress,
            },
            action.label
          )
        )
      ),
  }
})
jest.mock('../../features/routines/components/RoutineSheet', () => ({
  RoutineSheet: ({ open, children }) => (open ? children : null),
}))
jest.mock('../../components/ui/useCadenceColors', () => ({
  useCadenceColors: () => ({
    foreground: '#2d2235',
    muted: '#76627e',
    accent: '#624572',
    onSecondaryContainer: '#2d2235',
  }),
}))
jest.mock('react-native', () => {
  const React = require('react')
  const primitive = (name) =>
    function Primitive({ children, ...props }) {
      return React.createElement(name, props, children)
    }
  return {
    Keyboard: { dismiss: jest.fn() },
    View: primitive('View'),
  }
})
jest.mock('expo-router', () => ({
  router: { push: jest.fn() },
  useFocusEffect: () => {},
}))
jest.mock('../../components/ui/icons', () => {
  const Icon = () => null
  return {
    Dumbbell: Icon,
    Plus: Icon,
  }
})
jest.mock('../../features/workouts', () => ({
  useWorkouts: () => ({ workouts: [], loading: false, error: null, refetch: jest.fn() }),
}))
jest.mock('../../features/routines/components/RoutineEditorSheet', () => ({
  RoutineEditorSheet: () => null,
}))
jest.mock('../../lib/sync', () => ({ syncEngine: { resolveId: (_table, id) => id } }))

const React = require('react')
const { act, create } = require('react-test-renderer')
const { GuidedRoutinePattern } = require('../../features/routines/components/GuidedRoutinePattern')

const pattern = [
  { dayIndex: 1, dayType: 'REST', workoutId: null },
  { dayIndex: 2, dayType: 'WORKOUT', workoutId: null },
]

function renderEditor(onChange = jest.fn(), flexible = false) {
  let view
  act(() => {
    view = create(React.createElement(GuidedRoutinePattern, { pattern, flexible, onChange }))
  })
  return { view, onChange }
}

function button(view, label) {
  return view.root.findAllByType('Button').find((item) => item.props.accessibilityLabel === label)
}

test('the repeating cycle shows all day rows with accessible move and remove actions', () => {
  const { view } = renderEditor()

  expect(button(view, 'Day 1: Rest')).toBeDefined()
  expect(button(view, 'Day 2: Choose workout')).toBeDefined()
  expect(button(view, 'Actions for Day 1: Move earlier').props.disabled).toBe(true)
  expect(button(view, 'Actions for Day 2: Move later').props.disabled).toBe(true)
  expect(button(view, 'Actions for Day 1: Remove day')).toBeDefined()
  act(() => view.unmount())
})

test('move and remove actions update and reindex the cycle', () => {
  const { view, onChange } = renderEditor()

  act(() => button(view, 'Actions for Day 2: Move earlier').props.onPress())
  expect(onChange).toHaveBeenLastCalledWith([
    { dayIndex: 1, dayType: 'WORKOUT', workoutId: null },
    { dayIndex: 2, dayType: 'REST', workoutId: null },
  ])
  act(() =>
    view.update(
      React.createElement(GuidedRoutinePattern, {
        pattern: onChange.mock.calls.at(-1)[0],
        flexible: false,
        onChange,
      })
    )
  )

  act(() => button(view, 'Actions for Day 1: Remove day').props.onPress())
  expect(onChange).toHaveBeenLastCalledWith([{ dayIndex: 1, dayType: 'REST', workoutId: null }])
  act(() => view.unmount())
})
