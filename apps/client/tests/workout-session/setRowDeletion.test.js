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
  SwipeToDeleteRow: ({ children }) => children,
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
    (_exerciseId, setType) => {
      setSets((current) => [
        ...current,
        {
          id: 'set-2',
          setType,
          reps: null,
          weight: null,
          durationSeconds: category === 'CARDIO' ? 0 : undefined,
          completed: false,
        },
      ])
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
    onUpdateSet: updateSet,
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
