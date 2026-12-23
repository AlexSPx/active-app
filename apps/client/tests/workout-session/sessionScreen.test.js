jest.mock('../../features/settings/stores/settingsStore', () => ({
  useSettingsStore: (select) => select({ showRir: false, setShowRir: jest.fn() }),
}))
jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: {
    View: require('react-native').View,
    createAnimatedComponent: (Component) => Component,
  },
  cancelAnimation: jest.fn(),
  Easing: { linear: (value) => value, out: () => (value) => value, cubic: (value) => value },
  Extrapolation: { CLAMP: 'clamp' },
  interpolate: (value) => value,
  runOnJS: (fn) => fn,
  useAnimatedStyle: (callback) => callback(),
  useReducedMotion: jest.fn(() => false),
  useSharedValue: (value) => require('react').useRef({ value }).current,
  withSequence: (...values) => values.at(-1),
  withSpring: (value) => value,
  withTiming: (value) => value,
}))
jest.mock('react-native-gesture-handler', () => ({
  Gesture: {
    Pan: () => {
      const chain = {
        onBegin: () => chain,
        onUpdate: () => chain,
        onEnd: () => chain,
        onFinalize: () => chain,
        activeOffsetY: () => chain,
      }
      return chain
    },
  },
  GestureDetector: ({ children }) => children,
  GestureHandlerRootView: ({ children }) => children,
}))
jest.mock('../../features/exercises/components/ExerciseDemo', () => ({
  ExerciseDemo: 'ExerciseDemo',
}))
jest.mock('../../components/ui/icons', () => ({ ChevronLeft: 'ChevronLeft' }))
jest.mock('../../features/workouts/hooks/useWorkoutRecords', () => ({
  useWorkoutRecords: () => ({ workoutRecords: [] }),
}))
jest.mock('expo-router/react-navigation', () => ({ useHeaderHeight: () => 80 }))
jest.mock('expo-router', () => ({
  Stack: {
    Screen: (props) =>
      require('react').createElement('Screen', props, props.options?.headerRight?.() ?? null),
  },
}))
jest.mock('uniwind', () => ({
  useCSSVariable: () => ['#faf7fc', '#2d2235', '#76627e', '#dcd0e4', '#624572', '#faf5fc'],
}))
jest.mock('../../components/feedback/FeedbackProvider', () => ({
  useFeedback: () => ({ show: (...args) => mockToastShow(...args) }),
}))
jest.mock('@shopify/flash-list', () => {
  const React = require('react')
  return {
    FlashList: ({ ListHeaderComponent, ListFooterComponent, data, renderItem }) =>
      React.createElement(
        'FlashList',
        null,
        React.isValidElement(ListHeaderComponent)
          ? ListHeaderComponent
          : ListHeaderComponent
            ? React.createElement(ListHeaderComponent)
            : null,
        React.isValidElement(ListFooterComponent) ? ListFooterComponent : null,
        ...data.map((item, index) => renderItem({ item, index }))
      ),
  }
})
jest.mock('../../features/workout-session', () => {
  const React = require('react')
  return {
    WorkoutSessionExercise: (props) => React.createElement('Exercise', props),
    WorkoutSessionHeader: () => null,
    WorkoutActions: ({ onFinishWorkout }) => {
      mockFinishHandler = onFinishWorkout
      return React.createElement('WorkoutActions')
    },
    useWorkoutSession: () => mockSession,
    useRunningWorkoutStore: mockUseRunningWorkoutStore,
    RestTimerOverlay: (props) => React.createElement('RestTimerOverlay', props),
  }
})
jest.mock('../../navigation/useAppNavigation', () => ({
  useAppNavigation: () => ({ goBack: mockGoBack }),
}))
jest.mock('../../stores/authStore', () => ({
  useAuthStore: { getState: () => mockAuthState.current },
}))
jest.mock('../../features/workout-session/stores/runningWorkoutStore', () => ({
  useRunningWorkoutStore: mockUseRunningWorkoutStore,
}))

const React = require('react')
const { act, create } = require('react-test-renderer')
const { useUiStore } = require('../../stores/uiStore')
const { LOCAL_PROFILE_OWNER, setActiveProfileOwner } = require('../../lib/profileScope')

const mockToastShow = jest.fn()
const mockGoBack = jest.fn()
const mockFinishWorkout = jest.fn()
const mockRunningWorkoutState = { current: null }
const mockUseRunningWorkoutStore = Object.assign(
  (selector) => selector({ runningWorkout: mockRunningWorkoutState.current }),
  { getState: () => ({ runningWorkout: mockRunningWorkoutState.current }) }
)
const mockSession = {
  exercises: [],
  workoutName: 'Workout',
  workoutTag: 'In Progress',
  updateSet: jest.fn(),
  toggleSetComplete: jest.fn(),
  addSet: jest.fn(),
  removeSet: jest.fn(),
  startRestTimer: jest.fn(),
  extendRestTimer: jest.fn(),
  skipRestTimer: jest.fn(),
  finishWorkout: (...args) => mockFinishWorkout(...args),
  cancelWorkout: jest.fn(),
  activeTimer: null,
  restTime: 0,
  remainingRest: 0,
}
const mockAuthState = { current: null }
let mockFinishHandler
const WorkoutSessionScreen = require('../../app/workouts/session').default

describe('workout session completion', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    setActiveProfileOwner(LOCAL_PROFILE_OWNER)
    useUiStore.getState().reset()
    mockRunningWorkoutState.current = null
    mockAuthState.current = {
      isAuthenticated: false,
      isProfileTransitioning: false,
      profileOwnerId: LOCAL_PROFILE_OWNER,
      user: null,
    }
    mockFinishHandler = null
  })

  async function beginDeferredFinish() {
    let resolveFinish
    let rejectFinish
    mockFinishWorkout.mockImplementationOnce(
      () =>
        new Promise((resolve, reject) => {
          resolveFinish = resolve
          rejectFinish = reject
        })
    )
    let renderer
    act(() => {
      renderer = create(React.createElement(WorkoutSessionScreen))
    })
    let finishPromise
    await act(async () => {
      finishPromise = mockFinishHandler()
      await Promise.resolve()
    })
    return { finishPromise, renderer, resolveFinish, rejectFinish }
  }

  it('does not show an old completion when a save resolves during logout', async () => {
    const ownerId = 'account:user_a'
    setActiveProfileOwner(ownerId)
    mockAuthState.current = {
      isAuthenticated: true,
      isProfileTransitioning: false,
      profileOwnerId: ownerId,
      user: { id: 'user_a' },
    }
    const { finishPromise, renderer, resolveFinish } = await beginDeferredFinish()

    // Logout clears the overlay and an in-flight DB-ready callback clears its transition gate.
    useUiStore.getState().hideFinishedCongrats()
    mockAuthState.current = {
      ...mockAuthState.current,
      isAuthenticated: false,
      isProfileTransitioning: false,
      user: null,
    }
    let result
    await act(async () => {
      resolveFinish({ kind: 'local', workoutRecord: { id: 'old_record' } })
      result = await finishPromise
    })

    expect(result).toBe(false)
    expect(useUiStore.getState().finishedCongrats.visible).toBe(false)
    expect(mockToastShow).not.toHaveBeenCalled()
    act(() => renderer.unmount())
  })

  it('shows congrats when a save completes in the current profile', async () => {
    const ownerId = 'account:user_a'
    setActiveProfileOwner(ownerId)
    mockAuthState.current = {
      isAuthenticated: true,
      isProfileTransitioning: false,
      profileOwnerId: ownerId,
      user: { id: 'user_a' },
    }
    const { finishPromise, renderer, resolveFinish } = await beginDeferredFinish()
    const response = { kind: 'local', workoutRecord: { id: 'current_record' } }
    let result
    await act(async () => {
      resolveFinish(response)
      result = await finishPromise
    })

    expect(result).toBe(true)
    expect(useUiStore.getState().finishedCongrats).toEqual({
      visible: true,
      payload: response,
    })
    expect(mockToastShow).not.toHaveBeenCalled()
    act(() => renderer.unmount())
  })

  it('allows the saved session to clear before its completion result is shown', async () => {
    mockRunningWorkoutState.current = {
      id: 'workout_a',
      startTime: '2026-10-18T10:00:00.000Z',
    }
    const { finishPromise, renderer, resolveFinish } = await beginDeferredFinish()
    const response = { kind: 'local', workoutRecord: { id: 'current_record' } }
    mockRunningWorkoutState.current = null

    let result
    await act(async () => {
      resolveFinish(response)
      result = await finishPromise
    })

    expect(result).toBe(true)
    expect(useUiStore.getState().finishedCongrats.payload).toEqual(response)
    act(() => renderer.unmount())
  })

  it('does not show a saved completion after a different session replaces it', async () => {
    mockRunningWorkoutState.current = {
      id: 'workout_a',
      startTime: '2026-10-18T10:00:00.000Z',
    }
    const { finishPromise, renderer, resolveFinish } = await beginDeferredFinish()
    mockRunningWorkoutState.current = {
      id: 'workout_b',
      startTime: '2026-10-18T10:05:00.000Z',
    }

    let result
    await act(async () => {
      resolveFinish({ kind: 'local', workoutRecord: { id: 'old_record' } })
      result = await finishPromise
    })

    expect(result).toBe(false)
    expect(useUiStore.getState().finishedCongrats.visible).toBe(false)
    expect(mockToastShow).not.toHaveBeenCalled()
    act(() => renderer.unmount())
  })

  it('does not show a completion after its profile scope changes', async () => {
    const ownerId = 'account:user_a'
    setActiveProfileOwner(ownerId)
    mockAuthState.current = {
      isAuthenticated: true,
      isProfileTransitioning: false,
      profileOwnerId: ownerId,
      user: { id: 'user_a' },
    }
    const { finishPromise, renderer, resolveFinish } = await beginDeferredFinish()

    setActiveProfileOwner('account:user_b')
    mockAuthState.current = {
      isAuthenticated: true,
      isProfileTransitioning: false,
      profileOwnerId: 'account:user_b',
      user: { id: 'user_b' },
    }
    let result
    await act(async () => {
      resolveFinish({ kind: 'local', workoutRecord: { id: 'old_record' } })
      result = await finishPromise
    })

    expect(result).toBe(false)
    expect(useUiStore.getState().finishedCongrats.visible).toBe(false)
    expect(mockToastShow).not.toHaveBeenCalled()
    act(() => renderer.unmount())
  })

  it('does not show the retry toast for a missing result after logout', async () => {
    const ownerId = 'account:user_a'
    setActiveProfileOwner(ownerId)
    mockAuthState.current = {
      isAuthenticated: true,
      isProfileTransitioning: false,
      profileOwnerId: ownerId,
      user: { id: 'user_a' },
    }
    const { finishPromise, renderer, resolveFinish } = await beginDeferredFinish()

    useUiStore.getState().hideFinishedCongrats()
    mockAuthState.current = {
      ...mockAuthState.current,
      isAuthenticated: false,
      isProfileTransitioning: false,
      user: null,
    }
    let result
    await act(async () => {
      resolveFinish(undefined)
      result = await finishPromise
    })

    expect(result).toBe(false)
    expect(mockToastShow).not.toHaveBeenCalled()
    expect(useUiStore.getState().finishedCongrats.visible).toBe(false)
    act(() => renderer.unmount())
  })

  it('ignores a failed save that rejects after logout', async () => {
    const ownerId = 'account:user_a'
    setActiveProfileOwner(ownerId)
    mockAuthState.current = {
      isAuthenticated: true,
      isProfileTransitioning: false,
      profileOwnerId: ownerId,
      user: { id: 'user_a' },
    }
    const { finishPromise, renderer, rejectFinish } = await beginDeferredFinish()

    useUiStore.getState().hideFinishedCongrats()
    mockAuthState.current = {
      ...mockAuthState.current,
      isAuthenticated: false,
      isProfileTransitioning: false,
      user: null,
    }
    let result
    await act(async () => {
      rejectFinish(new Error('save failed'))
      result = await finishPromise
    })

    expect(result).toBe(false)
    expect(mockToastShow).not.toHaveBeenCalled()
    expect(useUiStore.getState().finishedCongrats.visible).toBe(false)
    act(() => renderer.unmount())
  })
})

test('dismisses keyboard after completing a set and unchecking clears rest', async () => {
  const dismiss = jest.spyOn(require('react-native').Keyboard, 'dismiss')
  const exercise = {
    sessionId: 'a',
    id: 's',
    name: 'Squat',
    sets: [
      { id: 'one', weight: 55, reps: 8, completed: false },
      { id: 'two', completed: false },
    ],
  }
  mockSession.exercises = [exercise]
  let renderer
  try {
    await act(async () => {
      renderer = create(React.createElement(WorkoutSessionScreen))
    })
    await act(async () => {
      renderer.root.findByType('Exercise').props.onToggleSetComplete('a', 'one')
      mockSession.exercises = [
        { ...exercise, sets: [{ id: 'one', completed: true }, exercise.sets[1]] },
      ]
      mockSession.activeTimer = 'one'
      renderer.update(React.createElement(WorkoutSessionScreen))
    })
    expect(dismiss).toHaveBeenCalledTimes(1)
    expect(renderer.root.findByType('Exercise').props.nextSetId).toBe('two')
    expect(
      renderer.root.findAllByProps({ accessibilityLabel: 'Undo completion of Squat, set 1' })
    ).toHaveLength(0)
    await act(async () => renderer.root.findByType('Exercise').props.onToggleSetComplete('a', 'one'))
    expect(mockSession.skipRestTimer).toHaveBeenCalled()
    expect(mockSession.toggleSetComplete).toHaveBeenLastCalledWith('a', 'one')
  } finally {
    dismiss.mockRestore()
    mockSession.exercises = []
    mockSession.activeTimer = null
    await act(async () => renderer?.unmount())
  }
})

test('repeated exercises expand independently and advancing opens the next group', async () => {
  mockSession.exercises = ['a', 'b', 'c'].map((sessionId) => ({
    id: 'squat',
    name: 'Squat',
    sessionId,
    sets: [{ id: sessionId, completed: false }],
  }))
  let renderer
  try {
    await act(async () => {
      renderer = create(React.createElement(WorkoutSessionScreen))
    })
    const rows = () => renderer.root.findAllByType('Exercise')
    const expanded = () => rows().map((row) => row.props.expanded)
    expect(expanded()).toEqual([true, false, false])
    await act(async () => rows()[2].props.onToggle('c'))
    expect(expanded()).toEqual([true, false, true])
    await act(async () => rows()[0].props.onToggle('a'))
    expect(expanded()).toEqual([false, false, true])
    mockSession.exercises = mockSession.exercises.map((exercise, index) =>
      index ? exercise : { ...exercise, sets: [{ id: 'a', completed: true }] }
    )
    await act(async () => renderer.update(React.createElement(WorkoutSessionScreen)))
    expect(expanded()).toEqual([false, true, true])
  } finally {
    mockSession.exercises = []
    await act(async () => renderer?.unmount())
  }
})

test.each([
  [false, false, 'Next · Squat'],
  [true, false, 'Next · Run'],
  [true, true, 'Next · Workout complete'],
])(
  'rest bar follows the first unfinished exercise (%s, %s)',
  async (strengthDone, timedDone, next) => {
    mockSession.exercises = [
      { id: 's', sessionId: 's', name: 'Squat', sets: [{ id: 'one', completed: strengthDone }] },
      {
        id: 'r',
        sessionId: 'r',
        name: 'Run',
        category: 'CARDIO',
        sets: [{ id: 'two', completed: timedDone }],
      },
    ]
    mockSession.activeTimer = 'one'
    let renderer
    try {
      await act(async () => {
        renderer = create(React.createElement(WorkoutSessionScreen))
      })
      expect(renderer.root.findByType('RestTimerOverlay').props.nextStepText).toBe(next)
      const list = renderer.root.findByType('FlashList')
      const screen = renderer.root.findByType('Screen')
      expect(renderer.root.findByType('WorkoutActions')).toBeDefined()
      expect(screen.findByProps({ accessibilityLabel: 'Show reps in reserve' })).toBeDefined()
      expect(list.findAllByType('WorkoutActions')).toHaveLength(0)
      expect(list.findAllByType('RestTimerOverlay')).toHaveLength(0)
    } finally {
      mockSession.exercises = []
      mockSession.activeTimer = null
      await act(async () => renderer?.unmount())
    }
  }
)
