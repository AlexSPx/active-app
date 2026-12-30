jest.mock('uniwind', () => ({ useUniwind: () => ({ theme: 'material-light' }) }))
const React = require('react')
const { create, act } = require('react-test-renderer')
const { Button, InputAccessoryView, Keyboard, Platform } = require('react-native')

jest.mock('../../components/ui/Controls', () => ({ TextField: 'TextField' }))
jest.mock('../../components/ui/CadenceOverlay', () => ({ CadenceOverlay: 'Overlay' }))
jest.mock('@expo/ui/swift-ui', () => ({
  Host: 'Host',
  Stepper: 'Stepper',
  Picker: 'Picker',
  Text: 'Label',
}))
jest.mock('@expo/ui/swift-ui/modifiers', () => ({
  labelsHidden: jest.fn(),
  pickerStyle: jest.fn(),
  tag: jest.fn(),
}))

const { StrengthTargetInput, DurationTargetInput } = require('../../components/ui/WorkoutSetFields')

let renderer
const originalOS = Platform.OS
beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true
  Platform.OS = 'ios'
  jest.spyOn(Keyboard, 'dismiss').mockImplementation(() => {})
})
afterEach(() => {
  act(() => renderer?.unmount())
  Platform.OS = originalOS
  jest.restoreAllMocks()
})

function renderField(Component, props) {
  act(() => {
    renderer = create(
      React.createElement(Component, {
        mode: 'session',
        index: 0,
        completed: false,
        isNext: true,
        ...props,
      })
    )
  })
  return renderer.root.findByType('TextField')
}

test.each([
  ['weight', 12.25, 1225, 100, 13.25],
  ['reps', null, 0, 1, 1],
  ['rir', 2, 2, 1, 3],
])('iOS %s steps in displayed units only while focused', (field, value, scaled, step, expected) => {
  const onChange = jest.fn()
  const input = renderField(StrengthTargetInput, { field, value, weightUnit: 'lb', onChange })
  expect(renderer.root.findByType(InputAccessoryView).props.nativeID).toBe(
    input.props.inputAccessoryViewID
  )
  expect(renderer.root.findAllByType('Stepper')).toHaveLength(0)
  act(() => input.props.onFocus())
  const control = renderer.root.findByType('Stepper')
  expect(control.props).toMatchObject({ value: scaled, min: 0, step })
  expect(onChange).not.toHaveBeenCalled()
  act(() => control.props.onValueChange(scaled + step))
  expect(input.props.value).toBe(String(expected))
  expect(onChange).toHaveBeenCalledWith(expected)
  act(() => renderer.root.findByType(Button).props.onPress())
  expect(Keyboard.dismiss).toHaveBeenCalled()
})

test('duration wheels discard cancelled edits and commit hours, minutes and seconds together', () => {
  const onChange = jest.fn()
  const input = renderField(DurationTargetInput, { seconds: 3723, onChange })
  const press = (title) =>
    act(() =>
      renderer.root
        .findAllByType(Button)
        .find((b) => b.props.title === title)
        .props.onPress()
    )
  press('Pick time')
  const wheels = () => renderer.root.findAllByType('Picker')
  expect(wheels().map((w) => w.props.selection)).toEqual([1, 2, 3])
  act(() => wheels()[1].props.onSelectionChange(25))
  press('Cancel')
  expect(onChange).not.toHaveBeenCalled()
  press('Pick time')
  act(() => wheels().forEach((w, index) => w.props.onSelectionChange([0, 7, 5][index])))
  press('Set time')
  expect(onChange).toHaveBeenCalledWith(425)
  expect(input.props.value).toBe('07:05')
  act(() => input.props.onBlur())
  expect(onChange).toHaveBeenCalledTimes(1)
})

test.each(['android', 'web'])('%s keeps ordinary numeric entry', (os) => {
  Platform.OS = os
  const input = renderField(StrengthTargetInput, {
    field: 'reps',
    value: null,
    onChange: jest.fn(),
  })
  expect(input.props.inputAccessoryViewID).toBeUndefined()
  expect(renderer.root.findAllByType(InputAccessoryView)).toHaveLength(0)
})
