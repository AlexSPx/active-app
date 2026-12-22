jest.mock('../../components/ui/AddStrengthSetButtonMenu', () =>
  require('../../components/ui/AddStrengthSetButtonMenu.android')
)
jest.mock('../../components/ui/ActionMenu', () => ({ ActionMenu: 'ActionMenu' }))
jest.mock('../../components/ui/Controls', () => ({ UiText: 'UiText' }))
jest.mock('../../components/ui/icons', () => ({ ChevronDown: 'ChevronDown' }))
jest.mock('../../components/ui/useCadenceColors', () => ({ useCadenceColors: () => ({}) }))
jest.mock('@expo/ui/jetpack-compose/modifiers', () => ({ size: jest.fn() }))
jest.mock('@expo/ui/jetpack-compose', () => {
  const React = require('react')
  const component = (name) => (props) => React.createElement(name, props)
  return {
    DropdownMenu: Object.assign(component('Menu'), { Trigger: 'Trigger', Items: 'Items' }),
    DropdownMenuItem: Object.assign(component('Item'), { Text: 'Label' }),
    Host: 'Host',
    RNHostView: 'RNHostView',
    Text: 'Text',
  }
})

const React = require('react')
const { create, act } = require('react-test-renderer')
const { AddStrengthSetButton } = require('../../components/ui/AddStrengthSetButton')

test('Android compact split button adds directly and closes the Compose menu after a choice', () => {
  const add = jest.fn()
  const amrap = jest.fn()
  let renderer
  act(() => {
    renderer = create(
      React.createElement(AddStrengthSetButton, {
        compact: true,
        exerciseName: 'Squat',
        onAddSet: add,
        onAddDropSet: jest.fn(),
        onAddAmrapSet: amrap,
      })
    )
  })
  const press = (accessibilityLabel) =>
    act(() => renderer.root.findByProps({ accessibilityLabel }).props.onPress())
  const menu = () => renderer.root.findByType('Menu').props
  press('Add set to Squat')
  expect(add).toHaveBeenCalledWith()
  expect(menu().expanded).toBe(false)
  press('Choose set type for Squat')
  expect(menu().expanded).toBe(true)
  const items = renderer.root.findAllByType('Item')
  expect(items.map((item) => item.findByType('Text').props.children)).toEqual([
    'Working set',
    'Warm-up set',
    'Drop set',
    'AMRAP set',
  ])
  act(() => items[3].props.onClick())
  expect(amrap).toHaveBeenCalledTimes(1)
  expect(menu().expanded).toBe(false)
  act(() => renderer.unmount())
})
