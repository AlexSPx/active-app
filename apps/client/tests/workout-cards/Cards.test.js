jest.mock('../../components/ui/CardActions', () => ({ CardActions: 'CardActions' }))
jest.mock('react-native', () => {
  const React = require('react')
  return {
    useWindowDimensions: () => ({ width: 390 }),
    ...Object.fromEntries(
      ['View', 'Text', 'Pressable', 'ScrollView', 'TextInput', 'ActivityIndicator'].map((name) => [
        name,
        React.forwardRef((props, ref) =>
          React.createElement(name, { ...props, ref }, props.children)
        ),
      ])
    ),
  }
})
jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: { View: require('react-native').View },
  useSharedValue: (value) => require('react').useRef({ value }).current,
  useAnimatedStyle: (callback) => callback(),
  useReducedMotion: jest.fn(() => false),
  withSpring: (value) => value,
}))
jest.mock('react-native-svg', () => ({
  __esModule: true,
  default: 'Svg',
  Circle: 'Circle',
  Defs: 'Defs',
  G: 'G',
  LinearGradient: 'LinearGradient',
  Path: 'Path',
  RadialGradient: 'RadialGradient',
  Rect: 'Rect',
  Stop: 'Stop',
  Text: 'SvgText',
}))
jest.mock('uniwind', () => ({
  useCSSVariable: () => ['#faf7fc', '#2d2235', '#76627e', '#dcd0e4', '#624572', '#faf5fc'],
}))
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ bottom: 0 }) }))
jest.mock('../../components/ui/icons', () => {
  const Icon = () => null
  return Object.fromEntries(
    [
      'Activity',
      'BicepsFlexed',
      'Calendar',
      'CalendarCheck',
      'CalendarDays',
      'Check',
      'CheckCircle2',
      'ChevronRight',
      'Clock',
      'Dumbbell',
      'Edit3',
      'Moon',
      'MoreHorizontal',
      'Play',
      'Repeat2',
      'Trash2',
      'Weight',
    ].map((name) => [name, Icon])
  )
})
jest.mock('../../components/ui/ActionMenu', () => ({
  ActionMenu: ({ actions, label, ...props }) =>
    require('react').createElement(
      'ActionMenu',
      { ...props, accessibilityLabel: label },
      actions.map((action) =>
        require('react').createElement(
          'Button',
          { key: action.label, ...action },
          require('react').createElement('Text', null, action.label)
        )
      )
    ),
}))
jest.mock('@shopify/flash-list', () => {
  const React = require('react')
  return {
    FlashList: React.forwardRef(({ data, renderItem, ListHeaderComponent, ...props }, ref) =>
      React.createElement(
        'FlashList',
        { ...props, ref },
        ListHeaderComponent,
        data.map((item) =>
          React.createElement(React.Fragment, { key: item.id }, renderItem({ item }))
        )
      )
    ),
  }
})
jest.mock('../../utils/haptics', () => ({ haptics: { medium: jest.fn(), light: jest.fn() } }))
jest.mock('../../components/ui/EmptyState', () => ({ EmptyState: () => null }))

const React = require('react')
const { act, create } = require('react-test-renderer')
const { WorkoutCard } = require('../../features/workouts/components/WorkoutCard')
const { WorkoutList } = require('../../features/workouts/components/WorkoutList')
const { RoutineCard } = require('../../features/routines/components/RoutineCard')

const strength = (name = 'Bench press', reps = [8, 8, 8]) => ({
  exerciseId: name,
  exerciseTitle: name,
  category: 'STRENGTH',
  reps,
  weight: [40, 40, 40],
})
const workout = {
  id: 'workout-1',
  title: 'Upper body',
  workoutTemplate: { exercises: [strength()] },
}
const routine = {
  id: 'routine-1',
  name: 'Strength & recovery',
  routineType: 'SEQUENTIAL',
  pattern: [
    { dayIndex: 1, dayType: 'WORKOUT', workoutId: workout.id },
    { dayIndex: 2, dayType: 'REST', workoutId: null },
  ],
}

function render(Component, props) {
  let renderer
  act(() => {
    renderer = create(React.createElement(Component, props))
  })
  return renderer
}
function texts(renderer) {
  return renderer.root.findAllByType('Text').map((node) => node.children.join(''))
}
function button(renderer, label) {
  return renderer.root
    .findAll((node) => node.type === 'Button' || node.type === 'Pressable')
    .find(
      (node) =>
        node.props.accessibilityLabel === label ||
        node.findAllByType('Text').some((text) => text.children.join('') === label)
    )
}

it('summarizes strength and cardio sets', () => {
  const mixed = {
    ...workout,
    workoutTemplate: {
      exercises: [
        strength(),
        {
          exerciseId: 'bike',
          exerciseTitle: 'Stationary bike',
          category: 'CARDIO',
          durationSeconds: [600, 600],
        },
      ],
    },
  }
  const renderer = render(WorkoutCard, {
    workout: mixed,
    onPress: jest.fn(),
    onStartWorkout: jest.fn(),
    isWorkoutRunning: false,
  })
  expect(texts(renderer)).toContain('2 exercises · 5 sets')
  expect(button(renderer, 'View workout Upper body').props.accessibilityHint).toContain(
    'Bench press, Stationary bike'
  )
})

it('keeps workout detail navigation separate from start, edit, and delete', () => {
  const handlers = {
    onStartWorkout: jest.fn(),
    onPress: jest.fn(),
    onEdit: jest.fn(),
    onDelete: jest.fn(),
  }
  const renderer = render(WorkoutCard, { workout, isWorkoutRunning: false, ...handlers })
  act(() =>
    renderer.root.findByProps({ accessibilityLabel: 'View workout Upper body' }).props.onPress()
  )
  expect(handlers.onPress).toHaveBeenCalledWith(workout)
  act(() => button(renderer, 'Start workout: Upper body').props.onPress())
  expect(handlers.onStartWorkout).toHaveBeenCalledWith(workout)
  act(() => button(renderer, 'Edit').props.onPress())
  expect(handlers.onEdit).toHaveBeenCalledWith(workout)
  act(() => button(renderer, 'Delete').props.onPress())
  expect(handlers.onDelete).toHaveBeenCalledWith(workout.id)
  expect(handlers.onPress).toHaveBeenCalledTimes(1)
})

it('only offers resume on the running workout and hides play for empty workouts', () => {
  const onStartWorkout = jest.fn()
  const onResume = jest.fn()
  const props = {
    workouts: [
      workout,
      { ...workout, id: 'other', title: 'Legs' },
      { id: 'empty', title: 'Empty', workoutTemplate: { exercises: [] } },
    ],
    onStartWorkout,
    onResume,
    isWorkoutRunning: true,
    runningWorkoutId: workout.id,
  }
  const renderer = render(WorkoutList, props)
  expect(button(renderer, 'Start workout: Legs')).toBeUndefined()
  expect(button(renderer, 'Resume workout: Legs')).toBeUndefined()
  act(() => button(renderer, 'Resume workout: Upper body').props.onPress())
  expect(onResume).toHaveBeenCalledTimes(1)
  expect(onStartWorkout).not.toHaveBeenCalled()
  act(() =>
    renderer.update(React.createElement(WorkoutList, { ...props, isWorkoutRunning: false }))
  )
  expect(button(renderer, 'Start workout: Empty')).toBeUndefined()
  act(() => button(renderer, 'Start workout: Legs').props.onPress())
  expect(onStartWorkout).toHaveBeenCalledWith(props.workouts[1])
})

it('updates edited sets and callbacks even when exercise IDs and names are unchanged', () => {
  const first = jest.fn()
  const latest = jest.fn()
  const renderer = render(WorkoutCard, { workout, onStartWorkout: first, isWorkoutRunning: false })
  const edited = {
    ...workout,
    workoutTemplate: { exercises: [strength('Bench press', [8, 8, 8, 8, 8])] },
  }
  act(() =>
    renderer.update(
      React.createElement(WorkoutCard, {
        workout: edited,
        onStartWorkout: latest,
        isWorkoutRunning: false,
      })
    )
  )
  expect(texts(renderer)).toContain('1 exercise · 5 sets')
  act(() => button(renderer, 'Start workout: Upper body').props.onPress())
  expect(latest).toHaveBeenCalledWith(edited)
  expect(first).not.toHaveBeenCalled()
})

it('updates workout titles through the list when IDs and list length stay the same', () => {
  const props = { workouts: [workout], onStartWorkout: jest.fn(), isWorkoutRunning: false }
  const renderer = render(WorkoutList, props)
  act(() =>
    renderer.update(
      React.createElement(WorkoutList, {
        ...props,
        workouts: [{ ...workout, title: 'Upper body revised' }],
      })
    )
  )
  expect(texts(renderer)).toContain('Upper body revised')
})

it('shows an active routine as a hero card with segmented progress', () => {
  const renderer = render(RoutineCard, {
    routine,
    isActive: true,
    completedCount: 1,
    totalCount: 3,
    onActivate: jest.fn(),
  })
  expect(texts(renderer)).toEqual(
    expect.arrayContaining(['Strength & recovery', 'Repeating cycle · 2 days'])
  )
  expect(
    renderer.root.findByProps({ accessibilityRole: 'progressbar' }).props.accessibilityValue
  ).toEqual({ min: 0, max: 3, now: 1 })
  expect(button(renderer, 'Set active routine')).toBeUndefined()
})

it('describes flexible weekly routines without an activation control on the card', () => {
  const onActivate = jest.fn()
  const renderer = render(RoutineCard, {
    routine: { ...routine, routineType: 'WEEKLY_COMPLETION', pattern: [routine.pattern[0]] },
    onActivate,
  })
  expect(texts(renderer)).toEqual(expect.arrayContaining(['Weekly goal · 1 workout']))
  expect(button(renderer, 'Set active routine')).toBeUndefined()
  act(() => button(renderer, 'Set active').props.onPress())
  expect(onActivate).toHaveBeenCalledWith(routine.id)
})

it('keeps routine actions separate and respects the disabled state', () => {
  const handlers = {
    onPress: jest.fn(),
    onActivate: jest.fn(),
    onEdit: jest.fn(),
    onDelete: jest.fn(),
    onStartFromToday: jest.fn(),
  }
  const renderer = render(RoutineCard, { routine, ...handlers })
  act(() => button(renderer, 'Start today').props.onPress())
  expect(handlers.onStartFromToday).toHaveBeenCalledWith(routine.id)
  act(() => button(renderer, 'Edit').props.onPress())
  expect(handlers.onEdit).toHaveBeenCalledWith(routine)
  act(() => button(renderer, 'Delete').props.onPress())
  expect(handlers.onDelete).toHaveBeenCalledWith(routine.id)
  expect(handlers.onPress).not.toHaveBeenCalled()
  act(() =>
    renderer.update(React.createElement(RoutineCard, { routine, ...handlers, disabled: true }))
  )
  expect(button(renderer, 'Set active').props.disabled).toBe(true)
  expect(
    renderer.root.findByProps({ accessibilityLabel: `More actions for ${routine.name}` }).props
      .disabled
  ).toBe(true)
  act(() => button(renderer, 'Set active').props.onPress())
  expect(handlers.onActivate).not.toHaveBeenCalled()
})

it('bounds exercise summaries and preserves every day in long cycles', () => {
  const manyExercises = {
    ...workout,
    workoutTemplate: {
      exercises: Array.from({ length: 6 }, (_, i) => strength(`Exercise ${i + 1}`)),
    },
  }
  const workoutRenderer = render(WorkoutCard, {
    workout: manyExercises,
    onPress: jest.fn(),
    onStartWorkout: jest.fn(),
    isWorkoutRunning: false,
  })
  expect(texts(workoutRenderer)).toContain('6 exercises · 18 sets')
  expect(button(workoutRenderer, 'View workout Upper body').props.accessibilityHint).toContain(
    'Exercise 1, Exercise 2, Exercise 3, Exercise 4, +2 more'
  )
  const longCycle = {
    ...routine,
    pattern: Array.from({ length: 9 }, (_, i) => ({ ...routine.pattern[0], dayIndex: i + 1 })),
  }
  const routineRenderer = render(RoutineCard, { routine: longCycle, isActive: true })
  expect(texts(routineRenderer)).toContain('Repeating cycle · 9 days')
  expect(
    routineRenderer.root.findByProps({ accessibilityRole: 'progressbar' }).props.accessibilityValue
      .max
  ).toBe(9)
})

it('counts only training days in flexible weekly summaries', () => {
  const renderer = render(RoutineCard, {
    routine: {
      ...routine,
      routineType: 'WEEKLY_COMPLETION',
      pattern: [routine.pattern[0], routine.pattern[1], { ...routine.pattern[0], dayIndex: 3 }],
    },
  })
  expect(texts(renderer)).toContain('Weekly goal · 2 workouts')
})

it('opens saved targets from Preview without starting, and starts the selected workout from Start', () => {
  const onPress = jest.fn()
  const onStartWorkout = jest.fn()
  const sessionWorkout = {
    ...workout,
    workoutTemplate: {
      exercises: [
        strength('Bench press'),
        strength('Row', [10, 8, 6]),
        { exerciseId: 'bike', exerciseTitle: 'Bike', category: 'CARDIO', durationSeconds: [600] },
      ],
    },
  }
  const renderer = render(WorkoutCard, {
    workout: sessionWorkout,
    sessionLabel: "Today's session",
    onPress,
    onStartWorkout,
    isWorkoutRunning: false,
  })
  expect(texts(renderer)).toEqual(
    expect.arrayContaining(["Today's session", 'Upper body', '3 exercises · 7 sets'])
  )
  expect(renderer.root.findByType('Svg').props.viewBox).toBe('0 0 120 120')
  expect(button(renderer, 'View workout Upper body').props.accessibilityHint).toContain(
    'Bench press, Row, Bike'
  )
  act(() => button(renderer, 'View workout Upper body').props.onPress())
  expect(onPress).toHaveBeenCalledWith(sessionWorkout)
  expect(onStartWorkout).not.toHaveBeenCalled()
  act(() => button(renderer, 'Start workout').props.onPress())
  expect(onStartWorkout).toHaveBeenCalledWith(sessionWorkout)
})

it('shows the gallery emblem on Home without replacing Resume', () => {
  const onResume = jest.fn()
  const onStartWorkout = jest.fn()
  const props = {
    workout,
    onResume,
    onStartWorkout,
    isWorkoutRunning: true,
  }
  const tree = render(WorkoutCard, props)
  expect(tree.root.findAllByType('Svg')).toHaveLength(0)
  act(() => tree.update(React.createElement(WorkoutCard, { ...props, sessionLabel: 'Today' })))
  expect(tree.root.findByType('Svg').props.viewBox).toBe('0 0 120 120')
  act(() => button(tree, 'Resume workout').props.onPress())
  expect(onResume).toHaveBeenCalledTimes(1)
  expect(onStartWorkout).not.toHaveBeenCalled()
})

it('previews workout contents and reuses the visible actions for swipes and long press', () => {
  const onDelete = jest.fn()
  const onStartWorkout = jest.fn()
  const renderer = render(WorkoutCard, {
    workout,
    onDelete,
    onStartWorkout,
    onEdit: jest.fn(),
    onPress: jest.fn(),
    isWorkoutRunning: false,
  })
  const card = renderer.root.findByType('CardActions').props
  expect(card.detail).toBe('Bench press')
  expect(card.actions.map((a) => a.label)).toEqual([
    'View workout',
    'Start workout',
    'Edit',
    'Delete',
  ])
  expect(card.swipeActions.map((a) => a.label)).toEqual(['Edit', 'Delete'])
  expect(card.swipeActions[1].destructive).toBe(true)
  act(() => card.swipeActions[1].onPress())
  expect(onDelete).toHaveBeenCalledWith(workout.id)
  expect(onStartWorkout).not.toHaveBeenCalled()
  act(() =>
    renderer.update(
      React.createElement(WorkoutCard, { workout, onStartWorkout, isWorkoutRunning: true })
    )
  )
  expect(renderer.root.findByType('CardActions').props.actions).toEqual([])
})
