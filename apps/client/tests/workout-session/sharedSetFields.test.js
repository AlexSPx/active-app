jest.mock('uniwind', () => ({ useUniwind: () => ({ theme: 'material-light' }) }))
const React = require('react')
const { act, create } = require('react-test-renderer')

jest.mock('../../components/ui/Controls', () => ({ TextField: 'TextField' }))

const { DurationTargetInput } = require('../../components/ui/WorkoutSetFields')

beforeAll(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true
})

test('session duration keeps digit entry and commits before blur', async () => {
  const onChange = jest.fn()
  let renderer
  await act(async () => {
    renderer = create(
      React.createElement(DurationTargetInput, {
        mode: 'session',
        index: 0,
        seconds: 900,
        completed: false,
        onChange,
      })
    )
  })
  const field = renderer.root.findByType('TextField')
  expect(field.props.keyboardType).toBe('number-pad')
  await act(async () => field.props.onChangeText('700'))
  expect(field.props.value).toBe('07:00')
  expect(onChange).toHaveBeenCalledTimes(1)
  expect(onChange).toHaveBeenCalledWith(420)
  await act(async () => field.props.onBlur())
  expect(onChange).toHaveBeenCalledTimes(1)
  await act(async () => renderer.unmount())
})

test('completed rows have no highlight even if next', () => {
  const {
    sessionSetAppearance,
  } = require('../../features/workout-session/components/sessionSetAppearance')
  expect(sessionSetAppearance(false, false)).toEqual({
    background: 'bg-background',
    highlighted: false,
  })
  expect(sessionSetAppearance(false, true)).toEqual({ background: 'bg-raised', highlighted: true })
  expect(sessionSetAppearance(true, true)).toEqual({
    background: 'bg-background',
    highlighted: false,
  })
})

test('completed duration fields use the completion tone instead of the default text', async () => {
  let renderer
  await act(async () => {
    renderer = create(
      React.createElement(DurationTargetInput, {
        mode: 'session',
        index: 0,
        seconds: 90,
        completed: true,
        isNext: false,
        onChange: jest.fn(),
      })
    )
  })
  expect(renderer.root.findByType('TextField').props.tone).toBe('session-complete')
  await act(async () => renderer.unmount())
})

test('AMRAP is a reps placeholder that clears on focus', () => {
  const { StrengthTargetInput } = require('../../components/ui/WorkoutSetFields')
  let renderer
  act(() => {
    renderer = create(
      React.createElement(StrengthTargetInput, {
        mode: 'session',
        field: 'reps',
        index: 0,
        amrap: true,
        value: null,
        completed: false,
        isNext: true,
        onChange: jest.fn(),
      })
    )
  })
  const field = renderer.root.findByType('TextField')
  expect(field.props.placeholder).toBe('AMRAP')
  act(() => field.props.onFocus())
  expect(field.props.placeholder).toBe('')
  act(() => renderer.unmount())
})
