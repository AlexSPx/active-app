jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
)
jest.mock('@shopify/flash-list', () => {
  const React = require('react')
  return {
    FlashList: ({ data, renderItem, keyExtractor }) =>
      React.createElement(
        React.Fragment,
        null,
        data.map((item, index) =>
          React.createElement(
            React.Fragment,
            { key: keyExtractor(item, index) },
            renderItem({ item, index })
          )
        )
      ),
  }
})
jest.mock('../../components/ui', () => ({
  Button: 'Button',
  DurationTargetInput: 'DurationTargetInput',
  StrengthTargetInput: 'StrengthTargetInput',
  SwipeToDeleteRow: 'SwipeToDeleteRow',
  UiText: 'Text',
  useCadenceColors: () => ({ onAccent: '#faf5fc' }),
}))
jest.mock('../../components/ui/CadenceOverlay', () => {
  const React = require('react')
  return {
    CadenceOverlay: ({ open, onClosed, children }) => {
      const wasOpen = React.useRef(false)
      React.useEffect(() => {
        if (wasOpen.current && !open) onClosed()
        wasOpen.current = open
      }, [open, onClosed])
      return open ? children : null
    },
  }
})
jest.mock('../../components/ui/icons', () => ({ Check: 'Check', ChevronDown: 'ChevronDown' }))

const { addSessionSet } = require('../../features/workout-session/utils')
const React = require('react')
const { act, create } = require('react-test-renderer')
const {
  WorkoutSessionExercise,
} = require('../../features/workout-session/components/WorkoutSessionExercise')

const updateSet = jest.fn()
const toggleComplete = jest.fn()
const removeSet = jest.fn()
const startRestTimer = jest.fn()

beforeAll(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true
})

beforeEach(() => {
  jest.clearAllMocks()
})

function SessionExerciseWithAddSet({ category, previousExercise }) {
  const [sets, setSets] = React.useState([
    {
      id: 'set-1',
      reps: category === 'CARDIO' ? null : 8,
      weight: category === 'CARDIO' ? null : 50,
      durationSeconds: category === 'CARDIO' ? 600 : undefined,
      completed: false,
    },
  ])
  const addSet = React.useCallback(
    (exerciseId, kind) => {
      setSets((current) =>
        addSessionSet(current, exerciseId, kind, category === 'CARDIO' ? 0 : undefined)
      )
    },
    [category]
  )

  return React.createElement(WorkoutSessionExercise, {
    exercise: {
      id: 'exercise-1',
      sessionId: 'session-exercise-1',
      name: category === 'CARDIO' ? 'Run' : 'Squat',
      category,
      primaryMuscles: [],
      secondaryMuscles: [],
      sets,
    },
    index: 0,
    previousExercise,
    onUpdateSet: (exerciseId, setId, values) => {
      updateSet(exerciseId, setId, values)
      setSets((current) => current.map((set) => (set.id === setId ? { ...set, ...values } : set)))
    },
    onToggleSetComplete: toggleComplete,
    onAddSet: addSet,
    onRemoveSet: removeSet,
    onStartRestTimer: startRestTimer,
  })
}

test.each([
  ['STRENGTH', 'Working set 1, change set type', 'Delete set', 'Add set to Squat'],
  ['CARDIO', 'Interval 1', 'Delete interval', 'Add interval to Run'],
])(
  '%s original row enables its delete action after adding a set',
  async (category, label, actionLabel, addLabel) => {
    let renderer
    await act(async () => {
      renderer = create(React.createElement(SessionExerciseWithAddSet, { category }))
    })

    const rowLabel = () => renderer.root.findByProps({ accessibilityLabel: label })
    expect(rowLabel().props.accessibilityActions).toEqual([])

    await act(async () => {
      renderer.root.findByProps({ accessibilityLabel: addLabel }).props.onPress()
    })

    expect(rowLabel().props.accessibilityActions).toEqual([{ name: 'delete', label: actionLabel }])
    await act(async () => renderer.unmount())
  }
)

test.each([
  ['Warm-up set', 'Warm-up set, change set type'],
  ['Working set', 'Working set 2, change set type'],
  ['Drop set', 'Working set 2, drop 1 reps'],
])('choosing %s from the arrow adds the selected set type', async (choice, rowLabel) => {
  let renderer
  await act(async () => {
    renderer = create(React.createElement(SessionExerciseWithAddSet, { category: 'STRENGTH' }))
  })
  await act(async () => {
    renderer.root.findByProps({ accessibilityLabel: 'Choose set type for Squat' }).props.onPress()
  })
  await act(async () => {
    renderer.root.findByProps({ accessibilityLabel: choice }).props.onPress()
  })
  expect(renderer.root.findByProps({ accessibilityLabel: rowLabel })).toBeDefined()
  await act(async () => renderer.unmount())
})

test('copying a previous result updates both fields without completing the set', async () => {
  let renderer
  await act(async () => {
    renderer = create(
      React.createElement(SessionExerciseWithAddSet, {
        category: 'STRENGTH',
        previousExercise: { weight: [60], reps: [7] },
      })
    )
  })
  await act(async () => {
    renderer.root
      .findByProps({
        accessibilityLabel: 'Copy previous result for Working set 1, 60 kilograms, 7 reps',
      })
      .props.onPress()
  })
  expect(updateSet).toHaveBeenCalledTimes(1)
  expect(updateSet).toHaveBeenCalledWith('session-exercise-1', 'set-1', { weight: 60, reps: 7 })
  expect(toggleComplete).not.toHaveBeenCalled()
  await act(async () => renderer.unmount())
})

test('the RIR setting shows and hides the column on a running strength session', async () => {
  const { useSettingsStore } = require('../../features/settings/stores/settingsStore')
  const { setShowRir } = useSettingsStore.getState()
  let renderer
  await act(async () => {
    renderer = create(React.createElement(SessionExerciseWithAddSet, { category: 'STRENGTH' }))
  })
  const rirInputs = () =>
    renderer.root
      .findAllByType('StrengthTargetInput')
      .filter((input) => input.props.field === 'rir')
  expect(rirInputs()).toHaveLength(0)
  await act(async () => setShowRir(true))
  expect(rirInputs()).toHaveLength(1)
  await act(async () => rirInputs()[0].props.onChange(2))
  expect(updateSet).toHaveBeenCalledWith('session-exercise-1', 'set-1', { rir: 2 })
  await act(async () => setShowRir(false))
  expect(rirInputs()).toHaveLength(0)
  await act(async () => renderer.unmount())
})

test('a drop set shows editable rows below its parent set', async () => {
  let renderer
  await act(async () => {
    renderer = create(React.createElement(SessionExerciseWithAddSet, { category: 'STRENGTH' }))
  })
  const control = (accessibilityLabel) => renderer.root.findByProps({ accessibilityLabel })
  const { Alert } = require('react-native')
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
  try {
    expect(
      renderer.root.findAllByProps({ accessibilityLabel: 'Working set 1, Add drop set' })
    ).toHaveLength(0)
    await act(async () => control('Working set 1, change set type').props.onPress())
    const setTypeActions = alert.mock.lastCall[2]
    expect(setTypeActions.map(({ text }) => text)).toEqual(['Warm-up', 'Working set', 'Drop set'])
    await act(async () => setTypeActions.find(({ text }) => text === 'Drop set').onPress())
  } finally {
    alert.mockRestore()
  }

  await act(async () => control('Working set 1, drop 1 weight in kilograms').props.onChange(40))
  await act(async () => control('Working set 1, drop 1 reps').props.onChange(5))
  const addDrop = renderer.root
    .findAllByType('Button')
    .find((button) =>
      button.findAllByType('Text').some((label) => label.props.children === '+ Add drop')
    )
  await act(async () => addDrop.props.onPress())
  expect(control('Working set 1, drop 2 reps').props.value).toBeNull()

  expect(control('Working set 1, drop 1 weight in kilograms').props.value).toBe(40)
  expect(control('Working set 1, drop 1 reps').props.value).toBe(5)
  expect(control('Working set 1, drop 2 reps')).toBeDefined()
  const labels = renderer.root
    .findAllByType('Text')
    .map(({ props }) => props.children)
    .flat()
  expect(labels).toEqual(expect.arrayContaining(['Drop set · Set 1', 'Start', 'Drop 1', 'Drop 2']))
  expect(renderer.root.findAllByType('DurationTargetInput')).toHaveLength(0)
  await act(async () => control('Working set 1, drop 2 weight in kilograms').props.onChange(30))
  await act(async () => control('Working set 1, drop 2 reps').props.onChange(4))
  const swipeAwayFirstDrop = () =>
    renderer.root
      .findAllByType('SwipeToDeleteRow')
      .find(
        (row) => row.findAllByProps({ accessibilityLabel: 'Working set 1, drop 1 reps' }).length
      )
      .props.onDelete()
  await act(async () => swipeAwayFirstDrop())
  expect(control('Working set 1, drop 1 weight in kilograms').props.value).toBe(30)
  expect(control('Working set 1, drop 1 reps').props.value).toBe(4)

  await act(async () => swipeAwayFirstDrop())
  expect(removeSet).not.toHaveBeenCalled()
  expect(
    renderer.root.findAllByProps({ accessibilityLabel: 'Working set 1, drop 1 reps' })
  ).toHaveLength(0)
  expect(control('Working set 1, change set type').findByType('Text').props.children).toContain(1)
  expect(
    renderer.root.findAllByType('StrengthTargetInput').map(({ props }) => props.value)
  ).toEqual([50, 8])

  await act(async () => renderer.unmount())
})
