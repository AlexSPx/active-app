jest.mock('../../components/ui/Controls', () => ({ Button: 'Button', UiText: 'Text' }))
jest.mock('../../components/ui/icons', () => ({ Plus: 'Plus' }))
jest.mock('../../components/ui/useCadenceColors', () => ({ useCadenceColors: () => ({}) }))
const React = require('react')
const { act, create } = require('react-test-renderer')
const { Alert } = require('react-native')
const { WorkoutActions } = require('../../features/workout-session/components/WorkoutActions')
test('empty finish never saves; partial finish requires explicit confirmation', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
  const finish = jest.fn().mockResolvedValue(true)
  const back = jest.fn()
  const props = { onFinishWorkout: finish, onGoBack: back, total: 3, completed: 0 }
  let tree
  try {
    await act(async () => {
      tree = create(React.createElement(WorkoutActions, props))
    })
    const press = () =>
      tree.root.findByProps({ accessibilityLabel: 'Finish workout' }).props.onPress()
    await act(async () => press())
    expect(alert.mock.lastCall[0]).toBe('No sets checked')
    expect(finish).not.toHaveBeenCalled()
    await act(async () => {
      tree.update(React.createElement(WorkoutActions, { ...props, completed: 1 }))
    })
    await act(async () => press())
    expect(alert.mock.lastCall[1]).toMatch('1 of 3 checked')
    expect(finish).not.toHaveBeenCalled()
    await act(async () => alert.mock.lastCall[2][1].onPress())
    expect(finish).toHaveBeenCalledTimes(1)
    expect(back).toHaveBeenCalledTimes(1)
  } finally {
    alert.mockRestore()
    await act(async () => tree.unmount())
  }
})
