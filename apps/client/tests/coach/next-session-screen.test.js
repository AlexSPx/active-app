const mockApply = jest.fn()
const mockRead = jest.fn()
const mockClient = { invalidateQueries: jest.fn() }
const mockDb = {}
jest.mock('../../lib/db/ProfileSQLiteProvider', () => ({ useProfileDatabase: () => mockDb }))
jest.mock('../../lib/repositories/CoachLibraryRepository', () => ({
  CoachLibraryRepository: class {
    sessionReview = mockRead
    applyProgression = mockApply
  },
}))
jest.mock('@tanstack/react-query', () => ({ useQueryClient: () => mockClient }))
jest.mock('../../components/ui/Controls', () => ({
  Button: 'Button',
  TextField: 'TextField',
  UiText: 'Text',
}))

const React = require('react')
const { create, act } = require('react-test-renderer')
const { getProfileScope } = require('../../lib/profileScope')
const { queryKeys } = require('../../lib/queryKeys')
const { canonicalLoad } = require('../../utils/load')
const NextSessionReview = require('../../features/coach/components/NextSessionReview').default

it('waits for effort, a safe load in the chosen unit, and explicit approval before applying once', async () => {
  const exercise = {
    exerciseId: 'bench',
    exerciseTitle: 'Bench',
    category: 'STRENGTH',
    weight: [canonicalLoad(100, 'lb')],
    reps: [8],
  }
  const scope = getProfileScope()
  const review = {
    scope,
    template: { exercises: [exercise] },
    records: [{ ...exercise, occurrence: 0, warmupSetIndices: [] }],
  }
  mockRead.mockResolvedValue(review)
  let tree
  await act(async () => {
    tree = create(
      React.createElement(NextSessionReview, { recordId: 'latest', workoutId: 'push', unit: 'lb' })
    )
  })
  expect(mockRead).toHaveBeenCalledWith('latest', 'push', scope)
  const fields = () => tree.root.findAllByType('TextField')
  const actions = () => tree.root.findAllByType('Button')
  expect(fields()).toHaveLength(1)
  expect(actions()).toHaveLength(0)
  act(() => fields()[0].props.onChangeText('2'))
  expect(fields()).toHaveLength(2)
  act(() => fields()[1].props.onChangeText('120'))
  expect(actions()).toHaveLength(0)
  act(() => fields()[1].props.onChangeText('105,5'))
  expect(JSON.stringify(tree.toJSON())).toContain('105.5 lb')
  expect(mockApply).not.toHaveBeenCalled()
  const approve = actions()[0].props.onPress
  await act(async () => {
    await Promise.all([approve(), approve()])
  })
  expect(mockApply).toHaveBeenCalledTimes(1)
  expect(mockApply).toHaveBeenCalledWith(review, {
    0: { reserve: 2, nextKg: canonicalLoad(105.5, 'lb') },
  })
  expect(mockClient.invalidateQueries).toHaveBeenCalledWith({
    queryKey: queryKeys.forOwner(scope.ownerId).workouts.all,
  })
  expect(actions()).toHaveLength(0)
  expect(JSON.stringify(tree.toJSON())).toContain('Targets updated')
  act(() => tree.unmount())
})
