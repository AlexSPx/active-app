jest.mock('../../components/ui/CadenceOverlay', () => ({ CadenceOverlay: 'Overlay' }))
jest.mock('../../components/ui/ActionMenu', () => ({ ActionMenu: 'ActionMenu' }))
jest.mock('../../components/ui/Controls', () => ({ UiText: 'UiText' }))
jest.mock('../../components/ui/icons', () => ({
  ChevronDown: 'ChevronDown',
  Flame: 'Flame',
  Repeat2: 'Repeat2',
  ArrowDown: 'ArrowDown',
  Dumbbell: 'Dumbbell',
  Timer: 'Timer',
}))

const React = require('react')
const { create, act } = require('react-test-renderer')
const { AddStrengthSetButton } = require('../../components/ui/AddStrengthSetButton')

test('compact split button adds directly and closes the descriptive options sheet after a choice', () => {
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
  const sheets = () => renderer.root.findAllByType('Overlay')
  press('Add set to Squat')
  expect(add).toHaveBeenCalledWith()
  expect(sheets()).toHaveLength(0)
  press('Choose set type for Squat')
  expect(sheets()[0].props.title).toBe('Add set')
  expect(
    sheets()[0]
      .findAllByType('UiText')
      .map(({ props }) => props.children)
  ).toEqual([
    'Working set',
    'Standard weight and reps',
    'Warm-up',
    'Prepare for your working sets',
    'Drop set',
    'Start heavy, then reduce the load',
    'AMRAP',
    'Log as many reps as possible',
  ])
  press('AMRAP')
  expect(amrap).toHaveBeenCalledTimes(1)
  expect(sheets()).toHaveLength(0)
  act(() => renderer.unmount())
})
