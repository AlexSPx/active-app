const React = require('react')
const { act, create } = require('react-test-renderer')
const mockCreate = jest.fn()
const mockInvalidate = jest.fn()
const mockStart = jest.fn()
const mockState = { runningWorkout: null }
jest.mock('../../lib/hooks/useRepository', () => ({
  useWorkoutRepository: () => ({ create: mockCreate }),
}))
jest.mock('../../lib/hooks/useProfileQueryKeys', () => ({
  useProfileQueryKeys: () => ({ workouts: { all: ['workouts'] } }),
}))
jest.mock('@tanstack/react-query', () => ({
  useQueryClient: () => ({ invalidateQueries: mockInvalidate }),
}))
jest.mock('../../components/ui/Controls', () => ({ Button: 'Button', UiText: 'Text' }))
jest.mock('../../features/launch/launchFacade', () => ({
  launchFacade: { auth: { getStartupPlan: () => ({ kind: 'local-profile' }) } },
}))
jest.mock('../../features/workout-session/stores/runningWorkoutStore', () => ({
  useRunningWorkoutStore: { getState: () => mockState },
}))
const { FirstWorkout } = require('../../features/training/components/FirstWorkout')

test('starting is explicit, uses real bundled IDs, saves once, then starts the persisted template', async () => {
  let tree
  const created = { id: 'starter' }
  mockCreate.mockResolvedValue(created)
  await act(async () => {
    tree = create(React.createElement(FirstWorkout, { onStart: mockStart }))
  })
  expect(mockCreate).not.toHaveBeenCalled()
  const press = tree.root.findByType('Button').props.onPress
  await act(async () => {
    await Promise.all([press(), press()])
  })
  expect(mockCreate).toHaveBeenCalledTimes(1)
  const [request, items] = mockCreate.mock.calls[0]
  expect(items).toHaveLength(3)
  expect(request.template.exercises.map((item) => item.exerciseId)).toEqual(
    items.map((item) => item.id)
  )
  expect(mockStart).toHaveBeenCalledWith(created)
  expect(mockInvalidate).toHaveBeenCalledTimes(1)
  await act(async () => tree.unmount())
})
