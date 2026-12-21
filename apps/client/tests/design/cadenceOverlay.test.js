let mockReducedMotion = false
let mockAnimationCompletions = []
let mockDeferAnimations = false
let mockLatestPanGesture = null

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 24, right: 0, bottom: 20, left: 0 }),
}))

jest.mock('react-native-gesture-handler', () => {
  const React = require('react')
  const { View } = require('react-native')
  return {
    Gesture: {
      Pan: () => {
        const handlers = {}
        const pan = {
          handlers,
          activeOffsetY(range) {
            handlers.activeOffsetY = range
            return pan
          },
          failOffsetX(range) {
            handlers.failOffsetX = range
            return pan
          },
          onStart(cb) {
            handlers.onStart = cb
            return pan
          },
          onUpdate(cb) {
            handlers.onUpdate = cb
            return pan
          },
          onEnd(cb) {
            handlers.onEnd = cb
            return pan
          },
          onFinalize(cb) {
            handlers.onFinalize = cb
            return pan
          },
        }
        mockLatestPanGesture = pan
        return pan
      },
    },
    GestureDetector: ({ gesture, children }) =>
      React.createElement('GestureDetector', { gesture }, children),
    GestureHandlerRootView: ({ children, ...props }) =>
      React.createElement(View, { testID: 'gesture-handler-root', ...props }, children),
  }
})

jest.mock('react-native-reanimated', () => {
  const React = require('react')
  const { View } = require('react-native')
  const runAnimation = (toValue, _config, callback) => {
    if (callback) {
      if (mockDeferAnimations) {
        mockAnimationCompletions.push(callback)
      } else {
        callback(true)
      }
    }
    return toValue
  }
  return {
    __esModule: true,
    default: {
      View: (props) => React.createElement(View, props, props.children),
    },
    useSharedValue: (initial) => React.useRef({ value: initial }).current,
    useAnimatedStyle: (fn) =>
      new Proxy(
        {},
        {
          get: (_target, prop) => fn()[prop],
          ownKeys: () => Reflect.ownKeys(fn()),
          getOwnPropertyDescriptor: (_target, prop) => Object.getOwnPropertyDescriptor(fn(), prop),
        }
      ),
    useReducedMotion: () => mockReducedMotion,
    withSpring: jest.fn(runAnimation),
    withTiming: jest.fn(runAnimation),
    cancelAnimation: jest.fn(),
    runOnJS: (fn) => fn,
    interpolate: (value, input, output) => {
      const [inMin, inMax] = input
      const [outMin, outMax] = output
      if (inMax === inMin) return outMin
      const t = Math.max(0, Math.min(1, (value - inMin) / (inMax - inMin)))
      return outMin + t * (outMax - outMin)
    },
    Extrapolation: { CLAMP: 'clamp' },
    Easing: { out: (e) => e, cubic: 'cubic' },
  }
})

const React = require('react')
const { act, create } = require('react-test-renderer')
const {
  AccessibilityInfo,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  StyleSheet,
  View,
} = require('react-native')
const { CadenceOverlay } = require('../../components/ui/CadenceOverlay')

let tree
let restoreRequestAnimationFrame

beforeEach(() => {
  mockReducedMotion = false
  mockAnimationCompletions = []
  mockDeferAnimations = false
  mockLatestPanGesture = null
})

afterEach(() => {
  act(() => tree?.unmount())
  tree = undefined
  restoreRequestAnimationFrame?.()
  restoreRequestAnimationFrame = undefined
  jest.restoreAllMocks()
})

function modal() {
  return tree.root.findByType(Modal)
}

function sheet() {
  return tree.root.findAll(
    (node) => node.props.className === 'rounded-t-3xl border-t border-divider bg-surface'
  )[0]
}

test('uses available keyboard-adjusted height for snap points, wraps modal in GestureHandlerRootView on native, and preserves back dismissal', () => {
  jest.replaceProperty(Platform, 'OS', 'ios')
  const onOpenChange = jest.fn()

  act(() => {
    tree = create(
      <CadenceOverlay
        open
        onOpenChange={onOpenChange}
        title="Choose a routine"
        snapPoints={[90, 50]}
        position={0}
      >
        <View />
      </CadenceOverlay>
    )
  })

  expect(modal().findAllByProps({ testID: 'gesture-handler-root' }).length).toBeGreaterThan(0)

  const availableSpace = tree.root.findAll(
    (node) =>
      node.props.className === 'flex-1 justify-end' &&
      Array.isArray(node.props.children) &&
      node.props.children.length === 2
  )[0]
  act(() => availableSpace.props.onLayout({ nativeEvent: { layout: { width: 360, height: 400 } } }))
  expect(StyleSheet.flatten(sheet().props.style).height).toBe(360)
  expect(tree.root.findByProps({ accessibilityRole: 'header' }).props.children).toBe(
    'Choose a routine'
  )
  expect(modal().props.visible).toBe(true)

  act(() => {
    tree.update(
      <CadenceOverlay
        open
        onOpenChange={onOpenChange}
        title="Choose a routine"
        snapPoints={[90, 50]}
        position={1}
      >
        <View />
      </CadenceOverlay>
    )
  })
  expect(StyleSheet.flatten(sheet().props.style).height).toBe(200)

  act(() => modal().props.onRequestClose())
  expect(onOpenChange).toHaveBeenCalledWith(false)
})

test('fit-content overlays keep their measured height with a safe-area-aware maximum', () => {
  act(() => {
    tree = create(
      <CadenceOverlay open onOpenChange={() => {}} title="Confirm change">
        <View />
      </CadenceOverlay>
    )
  })

  const availableSpace = tree.root.findAll(
    (node) =>
      node.props.className === 'flex-1 justify-end' &&
      Array.isArray(node.props.children) &&
      node.props.children.length === 2
  )[0]
  act(() => availableSpace.props.onLayout({ nativeEvent: { layout: { width: 360, height: 400 } } }))

  const style = StyleSheet.flatten(sheet().props.style)
  expect(style.height).toBeUndefined()
  expect(style.maxHeight).toBe(360)
})

test('dragging a controlled sheet changes detents, applies upward rubber-banding, then dismisses from its lowest detent', () => {
  const onOpenChange = jest.fn()
  const onPositionChange = jest.fn()

  const renderOverlay = (position) => (
    <CadenceOverlay
      open
      onOpenChange={onOpenChange}
      onPositionChange={onPositionChange}
      snapPoints={[85, 50, 25]}
      position={position}
      title="Workout details"
    >
      <View />
    </CadenceOverlay>
  )

  act(() => {
    tree = create(renderOverlay(0))
  })

  const detector = tree.root.findByType('GestureDetector')
  const handle = tree.root.findAll(
    (node) =>
      node.props.accessibilityLabel === 'Dismiss Workout details' &&
      node.props.className === 'h-touch items-center justify-center'
  )[0]
  expect(detector).toBeDefined()
  expect(handle).toBeDefined()
  expect(handle.props.accessibilityRole).toBe('button')
  expect(handle.props.accessibilityLabel).toBe('Dismiss Workout details')
  expect(typeof handle.props.onPress).toBe('function')

  expect(mockLatestPanGesture.handlers.activeOffsetY).toEqual([-8, 8])
  act(() => {
    mockLatestPanGesture.handlers.onStart()
    mockLatestPanGesture.handlers.onUpdate({ translationY: -100 })
  })
  // Drag down to next detent
  act(() => mockLatestPanGesture.handlers.onEnd({ translationY: 60, velocityY: 0 }))
  expect(onPositionChange).toHaveBeenLastCalledWith(1)
  expect(onOpenChange).not.toHaveBeenCalled()

  // Drag up to previous detent
  act(() => tree.update(renderOverlay(1)))
  act(() => mockLatestPanGesture.handlers.onEnd({ translationY: -60, velocityY: 0 }))
  expect(onPositionChange).toHaveBeenLastCalledWith(0)
  expect(onOpenChange).not.toHaveBeenCalled()

  // Drag down from lowest detent dismisses
  act(() => tree.update(renderOverlay(2)))
  act(() => mockLatestPanGesture.handlers.onEnd({ translationY: 60, velocityY: 0 }))
  expect(onOpenChange).toHaveBeenCalledTimes(1)
  expect(onOpenChange).toHaveBeenCalledWith(false)
})

test('a non-dismissible sheet ignores hardware back, backdrop press, and downward drag', () => {
  const onOpenChange = jest.fn()

  act(() => {
    tree = create(
      <CadenceOverlay
        open
        onOpenChange={onOpenChange}
        dismissible={false}
        snapPoints={[85, 50]}
        position={1}
        title="Saving workout"
      >
        <View />
      </CadenceOverlay>
    )
  })

  act(() => modal().props.onRequestClose())
  const backdrop = tree.root.findAll((node) => node.props.className === 'flex-1 bg-black/50')[0]
  act(() => backdrop.props.onPress())
  act(() => mockLatestPanGesture.handlers.onEnd({ translationY: 60, velocityY: 0 }))

  expect(onOpenChange).not.toHaveBeenCalled()
  expect(modal().props.visible).toBe(true)
})

function closingOverlay(platform, trigger = null) {
  jest.replaceProperty(Platform, 'OS', platform)
  mockDeferAnimations = true
  const onClosed = jest.fn()
  const scheduledFrames = []
  const originalRequestAnimationFrame = global.requestAnimationFrame
  global.requestAnimationFrame = (callback) => {
    scheduledFrames.push(callback)
    return scheduledFrames.length
  }
  restoreRequestAnimationFrame = () => {
    if (originalRequestAnimationFrame) {
      global.requestAnimationFrame = originalRequestAnimationFrame
    } else {
      delete global.requestAnimationFrame
    }
  }
  const restoreFocus = jest
    .spyOn(AccessibilityInfo, 'setAccessibilityFocus')
    .mockImplementation(() => {})
  jest.spyOn(require('react-native'), 'findNodeHandle').mockReturnValue(42)
  const returnFocusRef = { current: trigger }
  const renderOverlay = (open) => (
    <CadenceOverlay
      open={open}
      onOpenChange={() => {}}
      onClosed={onClosed}
      returnFocusRef={returnFocusRef}
      title="Actions"
    >
      <View />
    </CadenceOverlay>
  )
  act(() => {
    tree = create(renderOverlay(true))
  })
  act(() => mockAnimationCompletions[0](true))
  restoreFocus.mockClear()
  act(() => tree.update(renderOverlay(false)))
  return {
    onClosed,
    restoreFocus,
    animationCompletions: mockAnimationCompletions,
    scheduledFrames,
    renderOverlay,
  }
}

test.each(['ios', 'android'])(
  '%s completes closing once after its dismissal signal',
  (platform) => {
    const {
      onClosed,
      restoreFocus,
      animationCompletions: completions,
      scheduledFrames,
    } = closingOverlay(platform)
    expect(onClosed).not.toHaveBeenCalled()

    act(() => completions[1](false))
    expect(modal().props.visible).toBe(true)
    expect(onClosed).not.toHaveBeenCalled()
    act(() => completions[1](true))
    expect(modal().props.visible).toBe(false)
    if (platform === 'ios') act(() => scheduledFrames.forEach((callback) => callback()))
    expect(onClosed).not.toHaveBeenCalled()
    expect(restoreFocus).not.toHaveBeenCalled()

    const dismiss = platform === 'ios' ? modal().props.onDismiss : scheduledFrames[0]
    expect(scheduledFrames).toHaveLength(platform === 'ios' ? 0 : 1)
    act(() => dismiss())
    act(() => dismiss())
    expect(onClosed).toHaveBeenCalledTimes(1)
    expect(restoreFocus).toHaveBeenCalledTimes(1)
    expect(restoreFocus).toHaveBeenCalledWith(42)
  }
)

test.each(['ios', 'android'])('%s cancels an exit animation when reopened', (platform) => {
  const {
    onClosed,
    restoreFocus,
    animationCompletions: completions,
    scheduledFrames,
    renderOverlay,
  } = closingOverlay(platform)
  act(() => tree.update(renderOverlay(true)))
  act(() => completions[1](true))
  act(() => modal().props.onDismiss())
  expect(scheduledFrames).toHaveLength(0)
  expect(modal().props.visible).toBe(true)
  expect(onClosed).not.toHaveBeenCalled()
  expect(restoreFocus).not.toHaveBeenCalled()
})

test.each([
  ['ios', 'reopen'],
  ['ios', 'unmount'],
  ['android', 'reopen'],
  ['android', 'unmount'],
])('%s ignores a pending dismissal after %s', (platform, cancellation) => {
  const {
    onClosed,
    restoreFocus,
    animationCompletions: completions,
    scheduledFrames,
    renderOverlay,
  } = closingOverlay(platform)
  act(() => completions[1](true))
  const dismiss = platform === 'ios' ? modal().props.onDismiss : scheduledFrames[0]
  act(() => {
    if (cancellation === 'reopen') tree.update(renderOverlay(true))
    else tree.unmount()
  })
  act(() => dismiss())
  expect(onClosed).not.toHaveBeenCalled()
  expect(restoreFocus).not.toHaveBeenCalled()
})

test('Android sheets release keyboard padding on hide even when the event includes system bar space', async () => {
  const listeners = new Map()
  jest.spyOn(Keyboard, 'addListener').mockImplementation((event, listener) => {
    const callbacks = listeners.get(event) ?? new Set()
    callbacks.add(listener)
    listeners.set(event, callbacks)
    return { remove: () => callbacks.delete(listener) }
  })
  const keyboardEvents = {
    emit: (event, payload) => listeners.get(event)?.forEach((listener) => listener(payload)),
  }
  jest.replaceProperty(Platform, 'OS', 'android')
  act(() => {
    tree = create(
      <CadenceOverlay open onOpenChange={() => {}} snapPoints={[90]} title="Add widget">
        <View />
      </CadenceOverlay>
    )
  })

  const avoidance = () => tree.root.findByType(KeyboardAvoidingView)
  const layout = { x: 0, y: 0, width: 400, height: 889 }
  await act(async () =>
    avoidance()
      .findAllByType(View)[0]
      .props.onLayout({
        persist() {},
        nativeEvent: { layout },
      })
  )

  await act(async () =>
    keyboardEvents.emit('keyboardDidShow', {
      duration: 0,
      endCoordinates: { screenX: 0, screenY: 553, width: 400, height: 336 },
    })
  )
  const padding = () =>
    StyleSheet.flatten(avoidance().findAllByType(View)[0].props.style).paddingBottom
  expect(padding()).toBe(336)

  await act(async () =>
    keyboardEvents.emit('keyboardDidHide', {
      duration: 0,
      endCoordinates: { screenX: 0, screenY: 817, width: 400, height: 0 },
    })
  )
  expect(padding()).toBe(0)
})

test('closed overlays render nothing and skip Android keyboard listeners until opened', () => {
  jest.replaceProperty(Platform, 'OS', 'android')
  const addListener = jest
    .spyOn(Keyboard, 'addListener')
    .mockImplementation(() => ({ remove: jest.fn() }))
  const childRender = jest.fn(() => null)
  const Child = () => childRender()

  act(() => {
    tree = create(
      <CadenceOverlay open={false} onOpenChange={() => {}} title="Hidden">
        <Child />
      </CadenceOverlay>
    )
  })

  expect(tree.toJSON()).toBeNull()
  expect(addListener).not.toHaveBeenCalled()
  expect(childRender).not.toHaveBeenCalled()

  act(() => {
    tree.update(
      <CadenceOverlay open onOpenChange={() => {}} title="Hidden">
        <Child />
      </CadenceOverlay>
    )
  })

  expect(modal().props.visible).toBe(true)
  expect(addListener).toHaveBeenCalledWith('keyboardDidShow', expect.any(Function))
  expect(addListener).toHaveBeenCalledWith('keyboardDidHide', expect.any(Function))
  expect(childRender).toHaveBeenCalled()
})

test('web focuses the trigger without native handles and completes the pending action once', () => {
  const trigger = { focus: jest.fn() }
  const {
    onClosed,
    restoreFocus,
    animationCompletions: completions,
    scheduledFrames,
  } = closingOverlay('web', trigger)
  expect(modal().findAllByProps({ testID: 'gesture-handler-root' })).toHaveLength(0)
  act(() => completions[1](true))
  act(() => modal().props.onDismiss())
  act(() => scheduledFrames.forEach((cb) => cb()))
  expect(require('react-native').findNodeHandle).not.toHaveBeenCalled()
  expect(restoreFocus).not.toHaveBeenCalled()
  expect(trigger.focus).toHaveBeenCalledTimes(1)
  expect(onClosed).toHaveBeenCalledTimes(1)
})
