let mockReducedMotion = false
const mockWithSpring = jest.fn((value) => value)
const mockSelectionHaptic = jest.fn()

jest.mock('react-native-reanimated', () => {
  const React = require('react')
  return {
    __esModule: true,
    default: {
      View: (props) => React.createElement('AnimatedView', props, props.children),
      createAnimatedComponent: (Component) => Component,
    },
    useSharedValue: (value) => React.useRef({ value }).current,
    useAnimatedStyle: (callback) => callback(),
    useReducedMotion: () => mockReducedMotion,
    withSpring: (...args) => mockWithSpring(...args),
  }
})
jest.mock('../../utils/haptics', () => ({
  haptics: { selection: (...args) => mockSelectionHaptic(...args) },
}))

const React = require('react')
const { act, create } = require('react-test-renderer')
const { ActivityIndicator, StyleSheet } = require('react-native')
const { Button, SegmentedSelection, TextField, UiText } = require('../../components/ui/Controls')

beforeEach(() => {
  mockReducedMotion = false
  mockWithSpring.mockClear()
  mockSelectionHaptic.mockClear()
})

test('loading buttons expose a busy disabled state and an accessible label with a spinner', () => {
  let renderer
  const onPress = jest.fn()

  act(() => {
    renderer = create(
      <Button loading onPress={onPress} accessibilityLabel="Saving measurements">
        Saving measurements
      </Button>
    )
  })

  const button = renderer.toJSON()
  expect(button.props.accessibilityLabel).toBe('Saving measurements')
  expect(button.props.accessibilityState).toMatchObject({ busy: true, disabled: true })
  expect(renderer.root.findAllByType(ActivityIndicator)).toHaveLength(1)

  act(() => {
    renderer.update(
      <Button loading={false} onPress={onPress} accessibilityLabel="Save measurements">
        Save measurements
      </Button>
    )
  })

  const readyButton = renderer.toJSON()
  expect(readyButton.props.accessibilityLabel).toBe('Save measurements')
  expect(readyButton.props.accessibilityState).toMatchObject({ busy: false, disabled: false })
  expect(renderer.root.findAllByType(ActivityIndicator)).toHaveLength(0)
  act(() => renderer.unmount())
})

test('a disabled field stays labeled and becomes editable when enabled', () => {
  let renderer

  act(() => {
    renderer = create(
      <TextField accessibilityLabel="Body weight" disabled value="" onChangeText={() => {}} />
    )
  })

  const disabledField = renderer.toJSON()
  expect(disabledField.props.accessibilityLabel).toBe('Body weight')
  expect(disabledField.props.editable).toBe(false)

  act(() => {
    renderer.update(
      <TextField accessibilityLabel="Body weight" value="140" onChangeText={() => {}} />
    )
  })

  expect(renderer.toJSON().props.editable).not.toBe(false)
  act(() => renderer.unmount())
})

test('UiText applies tabular-nums for metric role and tabular prop', () => {
  let renderer
  act(() => {
    renderer = create(<UiText textRole="metric">12:34</UiText>)
  })
  expect(StyleSheet.flatten(renderer.toJSON().props.style)).toMatchObject({
    fontVariant: ['tabular-nums'],
  })

  act(() => {
    renderer.update(<UiText tabular>99</UiText>)
  })
  expect(StyleSheet.flatten(renderer.toJSON().props.style)).toMatchObject({
    fontVariant: ['tabular-nums'],
  })

  act(() => {
    renderer.update(<UiText>Plain text</UiText>)
  })
  expect(StyleSheet.flatten(renderer.toJSON().props.style)?.fontVariant).toBeUndefined()
  act(() => renderer.unmount())
})

test('Button animates press scale unless disabled or reduced motion is enabled', () => {
  let renderer
  const onPressIn = jest.fn()
  const onPressOut = jest.fn()
  act(() => {
    renderer = create(
      <Button onPress={() => {}} onPressIn={onPressIn} onPressOut={onPressOut}>
        Save
      </Button>
    )
  })
  const pressable = renderer.root.findByProps({ accessibilityRole: 'button' })
  act(() => pressable.props.onPressIn('in'))
  expect(mockWithSpring).toHaveBeenCalledWith(0.97, expect.any(Object))
  expect(onPressIn).toHaveBeenCalledWith('in')
  act(() => pressable.props.onPressOut('out'))
  expect(mockWithSpring).toHaveBeenCalledWith(1, expect.any(Object))
  expect(onPressOut).toHaveBeenCalledWith('out')

  mockWithSpring.mockClear()
  mockReducedMotion = true
  act(() => {
    renderer.update(<Button onPress={() => {}}>Save</Button>)
  })
  const reducedPressable = renderer.root.findByProps({ accessibilityRole: 'button' })
  act(() => reducedPressable.props.onPressIn('in'))
  expect(mockWithSpring).not.toHaveBeenCalled()
  act(() => renderer.unmount())
})

test('SegmentedSelection animates a sliding pill and triggers selection haptics on change', () => {
  let renderer
  const onValueChange = jest.fn()
  const options = [
    { value: 'kg', label: 'kg' },
    { value: 'lb', label: 'lb' },
  ]
  act(() => {
    renderer = create(
      <SegmentedSelection
        value="kg"
        options={options}
        onValueChange={onValueChange}
        accessibilityLabel="Weight unit"
      />
    )
  })
  const group = renderer.root.findByProps({ accessibilityRole: 'radiogroup' })
  act(() => group.props.onLayout({ nativeEvent: { layout: { width: 212, height: 48 } } }))
  expect(renderer.root.findAllByType('AnimatedView')).toHaveLength(1)

  const lbButton = renderer.root.findByProps({
    accessibilityLabel: 'lb',
    accessibilityRole: 'radio',
  })
  act(() => lbButton.props.onPress())
  expect(mockSelectionHaptic).toHaveBeenCalledTimes(1)
  expect(onValueChange).toHaveBeenCalledWith('lb')
  act(() => renderer.unmount())
})
