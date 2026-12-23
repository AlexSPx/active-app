jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: {
    View: require('react-native').View,
    createAnimatedComponent: (Component) => Component,
  },
  Easing: { linear: (value) => value, out: () => (value) => value, cubic: (value) => value },
  useAnimatedStyle: (callback) => callback(),
  useReducedMotion: jest.fn(() => false),
  useSharedValue: (value) => require('react').useRef({ value }).current,
  withSequence: (...values) => values.at(-1),
  withSpring: (value) => value,
  withTiming: (value) => value,
}))
jest.mock('../../utils/haptics', () => ({
  haptics: {
    light: jest.fn(),
    selection: jest.fn(),
    success: jest.fn(),
    error: jest.fn(),
  },
}))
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
  DurationTargetInput: (props) =>
    require('react').createElement('DurationTargetInput', { ...props, ref: props.inputRef }),
  StrengthTargetInput: (props) =>
    require('react').createElement('StrengthTargetInput', { ...props, ref: props.inputRef }),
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
        if (wasOpen.current && !open) onClosed?.()
        wasOpen.current = open
      }, [open, onClosed])
      return open ? children : null
    },
  }
})
jest.mock('../../components/ui/icons', () => ({
  Check: 'Check',
  ArrowDown: 'ArrowDown',
  Flame: 'Flame',
  Repeat2: 'Repeat2',
  X: 'X',
  ChevronDown: 'ChevronDown',
  Dumbbell: 'Dumbbell',
  Timer: 'Timer',
}))
jest.mock('../../components/ui/useCadenceColors', () => ({
  useCadenceColors: () => ({ accent: '#6549a9' }),
}))
jest.mock('uniwind', () => ({
  useCSSVariable: (key) => (key === '--color-on-session-complete' ? '#195d48' : '#d4ede1'),
}))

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

function SessionExerciseWithAddSet({
  category,
  equipment,
  exerciseName,
  previousExercise,
  empty = false,
  completed = false,
  stagedSet,
  onPlateKeyboardAction,
}) {
  const [sets, setSets] = React.useState([
    {
      id: 'set-1',
      reps: category === 'CARDIO' || empty ? null : 8,
      weight: category === 'CARDIO' || empty ? null : 50,
      durationSeconds: category === 'CARDIO' ? (empty ? 0 : 600) : undefined,
      completed,
      stagedSet,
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
      name: exerciseName ?? (category === 'CARDIO' ? 'Run' : 'Squat'),
      category,
      equipment,
      primaryMuscles: [],
      secondaryMuscles: [],
      sets,
    },
    expanded: true,
    onToggle: jest.fn(),
    previousExercise,
    onUpdateSet: (exerciseId, setId, values) => {
      updateSet(exerciseId, setId, values)
      setSets((current) => current.map((set) => (set.id === setId ? { ...set, ...values } : set)))
    },
    onToggleSetComplete: toggleComplete,
    onAddSet: addSet,
    onRemoveSet: removeSet,
    onStartRestTimer: startRestTimer,
    onPlateKeyboardAction,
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
  ['Warm-up', 'Warm-up set, change set type'],
  ['Working set', 'Working set 2, change set type'],
  ['Drop set', 'Working set 2, drop 1 reps'],
  ['AMRAP', 'Working set 2, AMRAP, change set type'],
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
        empty: true,
        previousExercise: { warmupSetIndices: [], weight: [60], reps: [7] },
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
  expect(
    renderer.root.findAllByProps({ accessibilityLabel: 'Working set 1, Add drop set' })
  ).toHaveLength(0)
  await act(async () => control('Working set 1, change set type').props.onPress())
  expect(control('Warm-up')).toBeDefined()
  expect(control('Working set')).toBeDefined()
  expect(control('Drop set')).toBeDefined()
  await act(async () => control('Drop set').props.onPress())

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
  expect(control('Drop set 1, change set type').findByType('Text').props.children).toBe(1)
  expect(labels).toEqual(expect.arrayContaining(['↳ 1', '↳ 2']))
  expect(labels).not.toContain('Start')
  expect(labels).not.toContain('One set')
  expect(renderer.root.findAllByProps({ label: 'Working set 1 completed' })).toHaveLength(1)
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
  await act(async () => control('Remove drop 1').props.onPress())
  expect(control('Working set 1, drop 1 weight in kilograms').props.value).toBe(30)
  expect(control('Working set 1, drop 1 reps').props.value).toBe(4)

  expect(renderer.root.findAllByProps({ accessibilityLabel: 'Remove drop 1' })).toHaveLength(0)
  await act(async () => swipeAwayFirstDrop())
  expect(control('Working set 1, drop 1 reps').props.value).toBe(4)
  await act(async () => control('Drop set 1, change set type').props.onPress())
  await act(async () => control('Working set').props.onPress())
  expect(removeSet).not.toHaveBeenCalled()
  expect(
    renderer.root.findAllByProps({ accessibilityLabel: 'Working set 1, drop 1 reps' })
  ).toHaveLength(0)
  expect(control('Working set 1, change set type').findByType('Text').props.children).toBe(1)
  expect(
    renderer.root.findAllByType('StrengthTargetInput').map(({ props }) => props.value)
  ).toEqual([50, 8])

  await act(async () => renderer.unmount())
})

test('the barbell calculator applies a target or plate total to the selected effort', async () => {
  const { Button, TextField } = require('../../components/ui/Controls')
  const AsyncStorage = require('@react-native-async-storage/async-storage')
  await AsyncStorage.clear()
  const onPlateKeyboardAction = jest.fn()
  let renderer
  await act(async () => {
    renderer = create(
      React.createElement(SessionExerciseWithAddSet, {
        category: 'STRENGTH',
        equipment: 'OTHER',
        exerciseName: 'Barbell Bench Press - Medium Grip',
        onPlateKeyboardAction,
        stagedSet: { technique: 'drop-set', efforts: [{ weight: 40, reps: 6 }] },
      })
    )
  })
  const press = async (control) => {
    await act(async () => control.props.onPress())
  }
  const labeled = (label) => renderer.root.findByProps({ accessibilityLabel: label })
  const button = (label) =>
    renderer.root.findAllByType(Button).find(({ props }) => props.children === label)
  const labeledButton = (label) =>
    renderer.root.findAllByType(Button).find(({ props }) => props.accessibilityLabel === label)
  const diagram = (label) =>
    renderer.root.findAllByProps({ accessibilityRole: 'image', accessibilityLabel: label })
  const openFor = async (fieldLabel) => {
    const field = labeled(fieldLabel)
    await act(async () => field.props.onFocus())
    const [openFromKeyboard] = onPlateKeyboardAction.mock.lastCall
    await act(async () => field.props.onBlur())
    expect(onPlateKeyboardAction).toHaveBeenLastCalledWith(null)
    await act(async () => openFromKeyboard())
  }
  try {
    await openFor('Working set 1 weight in kilograms')
    await act(async () => renderer.root.findByType(TextField).props.onChangeText('82.6'))
    expect(button('Use 82.5 kg')).toBeDefined()
    expect(button('85 kg')).toBeDefined()
    await press(button('85 kg'))
    expect(button('Use 85 kg')).toBeDefined()
    await press(button('82.5 kg'))
    expect(
      diagram('20 kg bar with 25 + 5 + 1.25 kg of plates on each side, from the center out').length
    ).toBeGreaterThan(0)
    await press(labeledButton('1.25 kg plates available'))
    expect(button('Use 82.5 kg')).toBeUndefined()
    expect(button('80 kg')).toBeDefined()
    await press(labeledButton('1.25 kg plates available'))
    await press(button('Use 82.5 kg'))
    expect(updateSet).toHaveBeenLastCalledWith('session-exercise-1', 'set-1', { weight: 82.5 })

    await openFor('Working set 1, drop 1 weight in kilograms')
    await press(labeledButton('15 kg bar'))
    await press(labeledButton('From plates'))
    expect(diagram('15 kg bar with no plates').length).toBeGreaterThan(0)
    await press(labeledButton('Add 20 kg per side'))
    expect(
      diagram('15 kg bar with 20 kg of plates on each side, from the center out').length
    ).toBeGreaterThan(0)
    await press(button('Use 55 kg'))
    expect(updateSet).toHaveBeenLastCalledWith('session-exercise-1', 'set-1', {
      stagedSet: { technique: 'drop-set', efforts: [{ weight: 55, reps: 6 }] },
    })
    await openFor('Working set 1 weight in kilograms')
    expect(labeledButton('15 kg bar').props.accessibilityState.selected).toBe(true)
  } finally {
    await act(async () => renderer.unmount())
  }
})

test('copy keeps typed weight and fills reps without touching drop efforts', async () => {
  let renderer
  await act(async () => {
    renderer = create(
      React.createElement(SessionExerciseWithAddSet, {
        category: 'STRENGTH',
        empty: true,
        previousExercise: {
          weight: [60],
          reps: [7],
          warmupSetIndices: [],
          stagedSets: [{ setIndex: 0, technique: 'drop-set', efforts: [{ weight: 40, reps: 9 }] }],
        },
        stagedSet: { technique: 'drop-set', efforts: [{ weight: null, reps: null }] },
      })
    )
  })
  const weights = renderer.root
    .findAllByType('StrengthTargetInput')
    .filter(({ props }) => props.field === 'weight')
  await act(async () => weights[0].props.onChange(55))
  await act(async () =>
    renderer.root
      .findByProps({
        accessibilityLabel: 'Copy previous result for Working set 1, 60 kilograms, 7 reps',
      })
      .props.onPress()
  )
  expect(updateSet).toHaveBeenLastCalledWith('session-exercise-1', 'set-1', { reps: 7 })
  await act(async () => weights[1].props.onChange(35))
  await act(async () =>
    renderer.root
      .findByProps({
        accessibilityLabel: 'Copy previous result for Working set 1, drop 1, 40 kilograms, 9 reps',
      })
      .props.onPress()
  )
  expect(updateSet.mock.lastCall[2].stagedSet.efforts).toEqual([{ weight: 35, reps: 9 }])
  await act(async () => renderer.unmount())
})

test('previous interval copies seconds and protects subsequent manual entry', async () => {
  let renderer
  await act(async () => {
    renderer = create(
      React.createElement(SessionExerciseWithAddSet, {
        category: 'CARDIO',
        empty: true,
        previousExercise: { weight: [], reps: [], durationSeconds: [95] },
      })
    )
  })
  const label = { accessibilityLabel: 'Copy previous interval 1, 95 seconds' }
  await act(async () => renderer.root.findByProps(label).props.onPress())
  expect(updateSet.mock.lastCall[2]).toEqual({ durationSeconds: 95 })
  await act(async () => renderer.root.findByType('DurationTargetInput').props.onChange(120))
  expect(renderer.root.findAllByProps(label)).toHaveLength(0)
  await act(async () => renderer.unmount())
})

test('pound display preserves exact previous kilograms and converts manual loads once', async () => {
  const { useSettingsStore } = require('../../features/settings/stores/settingsStore')
  const { setBodyWeightUnit } = useSettingsStore.getState()
  let renderer
  try {
    setBodyWeightUnit('lb')
    await act(async () => {
      renderer = create(
        React.createElement(SessionExerciseWithAddSet, {
          category: 'STRENGTH',
          empty: true,
          previousExercise: { warmupSetIndices: [], weight: [50], reps: [5] },
        })
      )
    })
    await act(async () =>
      renderer.root
        .findByProps({
          accessibilityLabel: 'Copy previous result for Working set 1, 110.23 pounds, 5 reps',
        })
        .props.onPress()
    )
    expect(updateSet.mock.lastCall[2]).toEqual({ weight: 50, reps: 5 })
    const input = renderer.root.findByProps({
      accessibilityLabel: 'Working set 1 weight in pounds',
    })
    expect(input.props.value).toBe(110.23)
    await act(async () => input.props.onChange(100))
    expect(updateSet.mock.lastCall[2].weight).toBeCloseTo(45.359237)
  } finally {
    await act(async () => renderer?.unmount())
    setBodyWeightUnit('kg')
  }
})

test.each([
  [290, 1],
  [320, 1],
  [360, 1],
  [360, 1.45],
])(
  '%ipx set grid keeps RIR, load, and Last addressable at %sx font scale',
  async (gridWidth, fontScale) => {
    const size = jest
      .spyOn(require('react-native'), 'useWindowDimensions')
      .mockReturnValue({ width: gridWidth + 30, height: 680, scale: 1, fontScale })
    const { useSettingsStore } = require('../../features/settings/stores/settingsStore')
    const { setShowRir } = useSettingsStore.getState()
    let renderer
    try {
      setShowRir(true)
      await act(async () => {
        renderer = create(
          React.createElement(SessionExerciseWithAddSet, {
            category: 'STRENGTH',
            empty: true,
            previousExercise: { warmupSetIndices: [0], weight: [20, 60], reps: [10, 8] },
          })
        )
      })
      const grid = renderer.root.findAllByProps({ testID: 'logger-set-grid' })[0]
      await act(async () => grid.props.onLayout({ nativeEvent: { layout: { width: gridWidth } } }))
      expect(grid.props.style.paddingHorizontal).toBe(3)
      const control = (label) => renderer.root.findByProps({ accessibilityLabel: label })
      expect(control('Copy previous result for Working set 1, 60 kilograms, 8 reps')).toBeTruthy()
      await act(async () => control('Working set 1 weight in kilograms').props.onChange(102.5))
      await act(async () => control('Working set 1 reps in reserve').props.onChange(0))
      await act(async () =>
        control('Copy previous result for Working set 1, 60 kilograms, 8 reps').props.onPress()
      )
      expect(control('Working set 1 weight in kilograms').props.value).toBe(102.5)
      expect(control('Working set 1 reps in reserve').props.value).toBe(0)
      expect(control('Working set 1 reps').props.value).toBe(8)
      expect(control('Working set 1 completed').props.accessibilityState.checked).toBe(false)
    } finally {
      await act(async () => renderer?.unmount())
      size.mockRestore()
      setShowRir(false)
    }
  }
)

test.each([
  ['STRENGTH', 'Working set 1 completed'],
  ['CARDIO', 'Interval 1 completed'],
])('%s checked rows only shade the round completion control', async (category, label) => {
  let renderer
  await act(async () => {
    renderer = create(React.createElement(SessionExerciseWithAddSet, { category, completed: true }))
  })
  const checked = renderer.root
    .findAllByProps({ accessibilityLabel: label })
    .filter((node) => node.props.accessibilityRole === 'checkbox')
  expect(checked[0].props.accessibilityState.checked).toBe(true)
  expect(
    renderer.root.findAll((node) => node.props.className?.includes('bg-session-complete')).length
  ).toBeGreaterThan(0)
  expect(
    checked[0].findAll((node) => node.props.className?.includes('rounded-full bg-session-complete'))
      .length
  ).toBeGreaterThan(0)
  expect(checked[0].findAllByType('Check')[0].props.color).toBe('#195d48')
  await act(async () => renderer.unmount())
})

test('switching a live set to AMRAP and back keeps the actual load and reps', async () => {
  let renderer
  await act(async () => {
    renderer = create(React.createElement(SessionExerciseWithAddSet, { category: 'STRENGTH' }))
  })
  const control = (accessibilityLabel) => renderer.root.findByProps({ accessibilityLabel })
  const press = async (label) => act(async () => control(label).props.onPress())
  await press('Working set 1, change set type')
  await press('AMRAP')
  expect(updateSet.mock.lastCall[2]).toMatchObject({ amrap: true, setType: 'working' })
  await press('Working set 1, AMRAP, change set type')
  await press('Working set')
  expect(updateSet.mock.lastCall[2]).toMatchObject({ amrap: false })
  expect(control('Working set 1 reps').props.value).toBe(8)
  expect(control('Working set 1 weight in kilograms').props.value).toBe(50)
  await act(async () => renderer.unmount())
})

test.each([
  ['STRENGTH', 'Add set to Squat', 'Working set 2 weight in kilograms'],
  ['STRENGTH', 'Warm-up', 'Warm-up set weight in kilograms'],
  ['CARDIO', 'Add interval to Run', 'duration'],
])('focuses the new input after %s %s', async (category, action, expected) => {
  const focus = jest.fn()
  let renderer
  await act(async () => {
    renderer = create(React.createElement(SessionExerciseWithAddSet, { category }), {
      createNodeMock: ({ props }) => ({
        focus: () => focus(props.accessibilityLabel ?? 'duration'),
      }),
    })
  })
  const press = async (accessibilityLabel) =>
    act(async () => {
      renderer.root.findByProps({ accessibilityLabel }).props.onPress()
    })
  expect(focus).not.toHaveBeenCalled()
  if (action === 'Warm-up') await press('Choose set type for Squat')
  await press(action)
  expect(focus).toHaveBeenCalledTimes(1)
  expect(focus).toHaveBeenCalledWith(expected)
  await act(async () => renderer.unmount())
})
