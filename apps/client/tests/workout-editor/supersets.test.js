jest.mock('../../lib/sync', () => ({
  syncEngine: {
    enqueue: jest.fn(),
    scheduleQueueProcessing: jest.fn(),
    withIdRemapLock: (op) => op(),
    resolveId: (_, id) => id,
  },
}))
jest.mock('../../features/settings/stores/settingsStore', () => ({
  useSettingsStore: (selector) =>
    selector({
      bodyWeightUnit: 'kg',
      restTimerEnabled: true,
      restTimerDefaultSeconds: 90,
    }),
}))
jest.mock('../../components/ui/useCadenceColors', () => ({
  useCadenceColors: () => ({
    accent: '#543363',
    foreground: '#2d2235',
    muted: '#695774',
    onAccent: '#ffffff',
  }),
}))
jest.mock('../../components/ui/Controls', () => {
  const React = require('react')
  return {
    Button: (props) => React.createElement('Button', props, props.children),
    Surface: (props) => React.createElement('Surface', props, props.children),
    TextField: (props) => React.createElement('TextField', props),
    UiText: (props) => React.createElement('UiText', props, props.children),
  }
})
jest.mock('../../components/ui/CadenceOverlay', () => ({
  CadenceOverlay: ({ open, children }) => (open ? children : null),
}))
jest.mock('../../components/ui/WorkoutSetFields', () => {
  const React = require('react')
  return {
    StrengthTargetInput: (props) => React.createElement('StrengthTargetInput', props),
    DurationTargetInput: (props) => React.createElement('DurationTargetInput', props),
  }
})
jest.mock('../../components/ui/SwipeToDeleteRow', () => ({
  SwipeToDeleteRow: ({ children }) => children,
}))
jest.mock('../../components/ui/AddStrengthSetButton', () => ({
  AddStrengthSetButton: 'AddStrengthSetButton',
}))
jest.mock('../../components/ui/icons', () => ({
  ArrowDown: 'ArrowDown',
  ArrowUp: 'ArrowUp',
  ChevronDown: 'ChevronDown',
  ChevronRight: 'ChevronRight',
  Dumbbell: 'Dumbbell',
  Minus: 'Minus',
  MoreHorizontal: 'MoreHorizontal',
  Plus: 'Plus',
  Repeat: 'Repeat',
  Timer: 'Timer',
  Trash2: 'Trash2',
}))

const React = require('react')
const { act, create } = require('react-test-renderer')
const { DatabaseSync } = require('node:sqlite')
const { syncEngine } = require('../../lib/sync')
const { WorkoutRepository } = require('../../lib/repositories/WorkoutRepository')
const {
  adjustSupersetRounds,
  canPairExercises,
  groupSupersetItems,
  moveWorkoutBlock,
  normalizeSupersetGroups,
  pairExercisesAsSuperset,
  swapSupersetExercises,
  ungroupSuperset,
} = require('../../features/workouts/supersets')
const {
  apiWorkoutToEditableExercises,
  buildUpdateWorkoutRequest,
  convertToCreateWorkoutRequest,
  validateWorkoutData,
} = require('../../utils/workoutUtils')
const { useWorkoutStore } = require('../../features/workouts/stores/createWorkoutStore')
const { useEditWorkoutStore } = require('../../features/workouts/stores/editWorkoutStore')
const { SupersetDraftCard } = require('../../features/workouts/components/SupersetDraftCard')

beforeAll(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true
})

beforeEach(() => {
  jest.clearAllMocks()
  useWorkoutStore.getState().reset()
  useEditWorkoutStore.getState().reset()
})

const bench = {
  id: 'bench',
  name: 'Bench press',
  category: 'STRENGTH',
  primaryMuscles: ['chest'],
  secondaryMuscles: ['triceps'],
  sets: [
    { weight: 60, reps: 8 },
    { weight: 60, reps: 8 },
  ],
}
const incline = {
  id: 'incline',
  name: 'Incline dumbbell press',
  category: 'STRENGTH',
  primaryMuscles: ['chest'],
  secondaryMuscles: [],
  sets: [
    { weight: 20, reps: 10 },
    { weight: 20, reps: 10 },
    { weight: 20, reps: 10 },
  ],
}
const row = {
  id: 'row',
  name: 'Seated row',
  category: 'STRENGTH',
  primaryMuscles: ['middle back'],
  secondaryMuscles: [],
  sets: [{ weight: 45, reps: 10 }],
}
const run = {
  id: 'run',
  name: 'Run',
  category: 'CARDIO',
  primaryMuscles: [],
  secondaryMuscles: [],
  sets: [{ weight: null, reps: null, durationSeconds: 600 }],
}

test('pairing syncs round counts, adjusts rounds in lockstep, swaps, moves as a unit, and ungroups cleanly', () => {
  const initial = [bench, incline, row, run]
  expect(canPairExercises(initial, 1, 2)).toBe(true)
  expect(canPairExercises(initial, 2, 3)).toBe(false) // cardio cannot be paired

  // Pair incline (3 sets) with row (1 set) -> row pads to 3 rounds with its last targets
  const paired = pairExercisesAsSuperset(initial, 1, 2)
  expect(paired[1].supersetGroup).toBe('superset-1')
  expect(paired[2].supersetGroup).toBe('superset-1')
  expect(paired[1].sets).toHaveLength(3)
  expect(paired[2].sets).toEqual([
    { weight: 45, reps: 10 },
    { weight: 45, reps: 10 },
    { weight: 45, reps: 10 },
  ])
  expect(validateWorkoutData('Upper body', paired)).toBeNull()

  const blocks = groupSupersetItems(paired)
  expect(blocks.map((b) => b.kind)).toEqual(['single', 'superset', 'single'])
  expect(blocks[1]).toMatchObject({ letter: 'A', label: 'Superset A', indices: [1, 2] })

  // Add a round -> both exercises grow to 4 rounds
  const fourRounds = adjustSupersetRounds(paired, 'superset-1', 1)
  expect(fourRounds[1].sets).toHaveLength(4)
  expect(fourRounds[2].sets).toHaveLength(4)

  // Remove down to minimum 1 round
  let shrunk = adjustSupersetRounds(fourRounds, 'superset-1', -1)
  shrunk = adjustSupersetRounds(shrunk, 'superset-1', -1)
  shrunk = adjustSupersetRounds(shrunk, 'superset-1', -1)
  shrunk = adjustSupersetRounds(shrunk, 'superset-1', -1)
  expect(shrunk[1].sets).toHaveLength(1)
  expect(shrunk[2].sets).toHaveLength(1)

  // Swap A1 and A2
  const swapped = swapSupersetExercises(paired, 'superset-1')
  expect(swapped.map((ex) => ex.id)).toEqual(['bench', 'row', 'incline', 'run'])
  expect(swapped[1].supersetGroup).toBe('superset-1')
  expect(swapped[2].supersetGroup).toBe('superset-1')

  // Move superset block earlier as a single unit (does not split)
  const movedUp = moveWorkoutBlock(paired, 1, -1)
  expect(movedUp.map((ex) => ex.id)).toEqual(['incline', 'row', 'bench', 'run'])
  expect(groupSupersetItems(movedUp)[0]).toMatchObject({ kind: 'superset', letter: 'A' })

  // Ungroup restores normal standalone exercises with sets preserved
  const ungrouped = ungroupSuperset(paired, 'superset-1')
  expect(ungrouped[1].supersetGroup).toBeUndefined()
  expect(ungrouped[2].supersetGroup).toBeUndefined()
  expect(ungrouped[1].sets).toHaveLength(3)
  expect(ungrouped[2].sets).toHaveLength(3)
})

test.each([
  ['create', useWorkoutStore],
  ['edit', useEditWorkoutStore],
])('%s store removes orphaned supersetGroup when one partner is deleted', (_label, store) => {
  const paired = pairExercisesAsSuperset([bench, incline, row], 1, 2)
  store.getState().setExercises(paired)
  expect(store.getState().selectedExercises[1].supersetGroup).toBe('superset-1')
  store.getState().removeExercise('row')
  const remaining = store.getState().selectedExercises
  expect(remaining.map((ex) => ex.id)).toEqual(['bench', 'incline'])
  expect(remaining[1].supersetGroup).toBeUndefined()
  expect(normalizeSupersetGroups(remaining)).toBe(remaining)
})

test('SupersetDraftCard adjusts rounds, edits targets, swaps, and ungroups', async () => {
  const paired = pairExercisesAsSuperset([incline, row], 0, 1)
  const onUpdateSets = jest.fn()
  const onAdjustRounds = jest.fn()
  const onSwap = jest.fn()
  const onMove = jest.fn()
  const onUngroup = jest.fn()

  let renderer
  await act(async () => {
    renderer = create(
      React.createElement(SupersetDraftCard, {
        letter: 'A',
        label: 'Superset A',
        exercises: [paired[0], paired[1]],
        canMoveUp: true,
        canMoveDown: false,
        onUpdateSets,
        onAdjustRounds,
        onSwap,
        onMove,
        onUngroup,
      })
    )
  })

  const texts = () =>
    renderer.root
      .findAllByType('UiText')
      .map((node) => React.Children.toArray(node.props.children).join(''))
      .join('\n')

  expect(texts()).toContain('Superset A')
  expect(texts()).toContain('Round 1 of 3')
  expect(texts()).toContain('A1')
  expect(texts()).toContain('A2')
  expect(texts()).toContain('Incline dumbbell press')
  expect(texts()).toContain('Seated row')
  expect(texts()).toContain('90s rest after each round')

  const headerNode = renderer.root.findByProps({ testID: 'superset-table-header' })
  const headerTexts = headerNode
    .findAllByType('UiText')
    .map((node) => React.Children.toArray(node.props.children).join(''))
  expect(headerTexts).toEqual(['Set', 'kg', 'Reps'])

  const tabsNode = renderer.root.findByProps({ testID: 'superset-round-tabs' })
  expect(
    tabsNode
      .findAllByType('UiText')
      .map((node) => React.Children.toArray(node.props.children).join(''))
  ).toEqual(['Round 1', 'Round 2', 'Round 3'])

  await act(async () => {
    renderer.root.findByProps({ accessibilityLabel: 'Add round to Superset A' }).props.onPress()
  })
  expect(onAdjustRounds).toHaveBeenCalledWith(1)

  await act(async () => {
    renderer.root
      .findByProps({ accessibilityLabel: 'Remove round from Superset A' })
      .props.onPress()
  })
  expect(onAdjustRounds).toHaveBeenCalledWith(-1)

  // Selected round renders A1 and A2 weight/reps inputs immediately (matching live session)
  const inputs = renderer.root.findAllByType('StrengthTargetInput')
  expect(inputs).toHaveLength(4) // 2 exercises * (weight + reps) for Round 1
  await act(async () => inputs[0].props.onChange(22.5))
  expect(onUpdateSets).toHaveBeenCalledWith('incline', [
    { weight: 22.5, reps: 10, coachBodyweight: false },
    { weight: 20, reps: 10 },
    { weight: 20, reps: 10 },
  ])

  // Switching to Round 2 edits round 2 targets
  await act(async () => {
    renderer.root.findByProps({ accessibilityLabel: 'Round 2' }).props.onPress()
  })
  expect(texts()).toContain('Round 2 of 3')
  const round2Inputs = renderer.root.findAllByType('StrengthTargetInput')
  await act(async () => round2Inputs[2].props.onChange(50))
  expect(onUpdateSets).toHaveBeenCalledWith('row', [
    { weight: 45, reps: 10 },
    { weight: 50, reps: 10, coachBodyweight: false },
    { weight: 45, reps: 10 },
  ])

  // Open actions overlay to swap and ungroup
  await act(async () => {
    renderer.root.findByProps({ accessibilityLabel: 'Actions for Superset A' }).props.onPress()
  })
  await act(async () => {
    renderer.root.findByProps({ accessibilityLabel: 'Swap A1 and A2' }).props.onPress()
  })
  expect(onSwap).toHaveBeenCalledTimes(1)

  await act(async () => {
    renderer.root.findByProps({ accessibilityLabel: 'Actions for Superset A' }).props.onPress()
  })
  await act(async () => {
    renderer.root.findByProps({ accessibilityLabel: 'Ungroup Superset A' }).props.onPress()
  })
  expect(onUngroup).toHaveBeenCalledTimes(1)
  await act(async () => renderer.unmount())
})

test('real SQLite: superset grouping persists locally, survives server hydration, and never leaks into strict API requests', async () => {
  const sql = new DatabaseSync(':memory:')
  sql.exec(
    'CREATE TABLE workouts (id TEXT PRIMARY KEY,title,notes,created_at,updated_at,workout_template,is_deleted DEFAULT 0,is_synced,synced_at,server_version)'
  )
  const db = {
    getFirstAsync: async (query, ...values) => sql.prepare(query).get(...values),
    runAsync: async (query, ...values) => sql.prepare(query).run(...values),
    withTransactionAsync: async (fn) => {
      sql.exec('BEGIN')
      try {
        await fn()
        sql.exec('COMMIT')
      } catch (e) {
        sql.exec('ROLLBACK')
        throw e
      }
    },
  }

  const paired = pairExercisesAsSuperset([bench, incline, row], 1, 2)
  const createRequest = convertToCreateWorkoutRequest('Upper body', paired)
  // Strict API payload must not contain supersetGroup
  expect(createRequest.template.exercises.every((ex) => !('supersetGroup' in ex))).toBe(true)

  const repo = new WorkoutRepository(db)
  const created = await repo.create(createRequest, paired)
  const reopened = await new WorkoutRepository(db).getById(created.id)
  expect(reopened.workoutTemplate.exercises.map((ex) => ex.supersetGroup)).toEqual([
    undefined,
    'superset-1',
    'superset-1',
  ])
  expect(
    syncEngine.enqueue.mock.calls[0][0].payload.template.exercises[1].supersetGroup
  ).toBeUndefined()

  // Editable round-trip preserves superset grouping
  const editable = apiWorkoutToEditableExercises(reopened)
  expect(editable.map((ex) => ex.supersetGroup)).toEqual([undefined, 'superset-1', 'superset-1'])

  // Server hydration without supersetGroup preserves local superset grouping when exercise order matches
  const serverVersion = {
    ...reopened,
    title: 'Upper body synced',
    version: 3,
    workoutTemplate: {
      ...reopened.workoutTemplate,
      exercises: reopened.workoutTemplate.exercises.map(({ supersetGroup: _omit, ...ex }) => ex),
    },
  }
  await repo.hydrateWorkouts([serverVersion])
  const afterHydrate = await new WorkoutRepository(db).getById(created.id)
  expect(afterHydrate.title).toBe('Upper body synced')
  expect(afterHydrate.workoutTemplate.exercises.map((ex) => ex.supersetGroup)).toEqual([
    undefined,
    'superset-1',
    'superset-1',
  ])

  // Updating rounds + ungrouping persists cleanly without leaking supersetGroup
  const ungrouped = ungroupSuperset(adjustSupersetRounds(editable, 'superset-1', 1), 'superset-1')
  const updatePayload = buildUpdateWorkoutRequest({ exercises: ungrouped })
  await repo.update(created.id, updatePayload, ungrouped)
  const afterEdit = await new WorkoutRepository(db).getById(created.id)
  expect(afterEdit.workoutTemplate.exercises.map((ex) => ex.supersetGroup)).toEqual([
    undefined,
    undefined,
    undefined,
  ])
  expect(afterEdit.workoutTemplate.exercises[1].reps).toHaveLength(4)
  expect(afterEdit.workoutTemplate.exercises[2].reps).toHaveLength(4)
  expect(
    syncEngine.enqueue.mock.calls[1][0].payload[1].template.exercises.every(
      (ex) => !('supersetGroup' in ex)
    )
  ).toBe(true)

  sql.close()
})

test('ExerciseEditor exposes pair-as-superset action in its menu when a partner is available', async () => {
  const ExerciseEditor = require('../../features/exercises/components/ExerciseEditor').default
  const onPairAsSuperset = jest.fn()
  let renderer
  await act(async () => {
    renderer = create(
      React.createElement(ExerciseEditor, {
        exercise: incline,
        onUpdateSets: jest.fn(),
        onAddSet: jest.fn(),
        onRemoveSet: jest.fn(),
        pairPartnerName: 'Seated row',
        onPairAsSuperset,
      })
    )
  })
  await act(async () => {
    renderer.root
      .findByProps({ accessibilityLabel: 'Actions for Incline dumbbell press' })
      .props.onPress()
  })
  await act(async () => {
    renderer.root
      .findByProps({
        accessibilityLabel: 'Pair Incline dumbbell press with Seated row as superset',
      })
      .props.onPress()
  })
  expect(onPairAsSuperset).toHaveBeenCalledTimes(1)
  await act(async () => renderer.unmount())
})
