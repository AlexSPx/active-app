import type { TextInstance, ViewInstance } from 'react-native'
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react'
import {
  AccessibilityInfo,
  findNodeHandle,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  Text,
  useWindowDimensions,
  View,
} from 'react-native'
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler'
import Animated, {
  cancelAnimation,
  Easing,
  Extrapolation,
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

type CadenceOverlayProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  children: ReactNode
  title?: string
  dismissible?: boolean
  snapPoints?: readonly number[]
  position?: number
  onPositionChange?: (position: number) => void
  onClosed?: () => void
  returnFocusRef?: RefObject<ViewInstance | null>
}

const CLOSE_DISTANCE = 48
const CLOSE_VELOCITY = 600
const OPEN_SPRING = { damping: 26, stiffness: 280, mass: 0.85 }
const SNAP_SPRING = { damping: 24, stiffness: 260, mass: 0.8 }
const DETENT_SPRING = { damping: 26, stiffness: 240, mass: 0.85 }

export function CadenceOverlay({
  open,
  onOpenChange,
  children,
  title,
  dismissible = true,
  snapPoints,
  position,
  onPositionChange,
  onClosed,
  returnFocusRef,
}: CadenceOverlayProps) {
  const insets = useSafeAreaInsets()
  const { height } = useWindowDimensions()
  const reducedMotion = useReducedMotion()
  const [availableHeight, setAvailableHeight] = useState(height)
  const [keyboardVisible, setKeyboardVisible] = useState(() =>
    open ? Keyboard.isVisible() : false
  )
  const points = snapPoints?.length ? snapPoints : undefined
  const detentsCount = points?.length ?? 0
  const [localPosition, setLocalPosition] = useState(0)
  const requestedPosition = position ?? localPosition
  const activePosition =
    points && Number.isFinite(requestedPosition)
      ? Math.round(Math.max(0, Math.min(points.length - 1, requestedPosition)))
      : 0
  const maxPoint = points?.[0] ?? 90
  const activePoint = points?.[activePosition] ?? maxPoint
  const [phase, setPhase] = useState<'closed' | 'visible' | 'dismissing'>(
    open ? 'visible' : 'closed'
  )
  const mounted = open || phase === 'visible'
  const translateY = useSharedValue(open ? 0 : height)
  const backdropOpacity = useSharedValue(open ? 1 : 0)
  const dragStartY = useSharedValue(0)
  const targetSheetHeight = points ? (availableHeight * activePoint) / 100 : 0
  const sheetHeight = useSharedValue(targetSheetHeight)
  const prevAvailableHeightRef = useRef(availableHeight)
  const closeVelocityRef = useRef(0)
  const titleRef = useRef<TextInstance>(null)
  const handleRef = useRef<ViewInstance>(null)
  const closeCompletion = useRef<(() => void) | null>(null)
  const current = useRef({
    open,
    dismissible,
    points,
    position: activePosition,
    onOpenChange,
    onPositionChange,
    onClosed,
    returnFocusRef,
  })
  current.current = {
    open,
    dismissible,
    points,
    position: activePosition,
    onOpenChange,
    onPositionChange,
    onClosed,
    returnFocusRef,
  }

  const focus = useCallback((ref: RefObject<ViewInstance | TextInstance | null>) => {
    if (Platform.OS === 'web') {
      // RN Web uses DOM refs. Native focus handles throw here and can prevent
      // the pending action (for example Edit workout) from ever running.
      ref.current?.focus?.()
      return
    }
    const tag = findNodeHandle(ref.current)
    if (tag != null) AccessibilityInfo.setAccessibilityFocus(tag)
  }, [])

  const requestClose = useCallback(() => {
    if (!current.current.dismissible) return
    Keyboard.dismiss()
    current.current.onOpenChange(false)
  }, [])

  const requestCloseWithVelocity = useCallback(
    (velocityY: number) => {
      closeVelocityRef.current = Math.max(0, velocityY)
      requestClose()
    },
    [requestClose]
  )

  const setPosition = useCallback((next: number) => {
    setLocalPosition(next)
    current.current.onPositionChange?.(next)
  }, [])

  useEffect(() => {
    if (!points) return
    const layoutChanged = Math.abs(prevAvailableHeightRef.current - availableHeight) > 1
    prevAvailableHeightRef.current = availableHeight
    if (layoutChanged || reducedMotion) {
      sheetHeight.value = targetSheetHeight
    } else {
      sheetHeight.value = withSpring(targetSheetHeight, DETENT_SPRING)
    }
  }, [availableHeight, points, reducedMotion, sheetHeight, targetSheetHeight])

  const panGesture = useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetY([-8, 8])
        .failOffsetX([-20, 20])
        .onStart(() => {
          dragStartY.value = Math.max(0, translateY.value)
        })
        .onUpdate((event) => {
          const raw = dragStartY.value + event.translationY
          translateY.value = raw < 0 ? raw * 0.18 : raw
        })
        .onEnd((event) => {
          const movedDown = event.translationY > CLOSE_DISTANCE || event.velocityY > CLOSE_VELOCITY
          const movedUp = event.translationY < -CLOSE_DISTANCE || event.velocityY < -CLOSE_VELOCITY
          const snapToRest = () => {
            translateY.value = reducedMotion
              ? withTiming(0, { duration: 100 })
              : withSpring(0, { ...SNAP_SPRING, velocity: event.velocityY })
          }

          if (movedDown && detentsCount > 0 && activePosition < detentsCount - 1) {
            runOnJS(setPosition)(activePosition + 1)
            snapToRest()
            return
          }
          if (movedUp && detentsCount > 0 && activePosition > 0) {
            runOnJS(setPosition)(activePosition - 1)
            snapToRest()
            return
          }
          if (movedDown && dismissible) {
            runOnJS(requestCloseWithVelocity)(event.velocityY)
            return
          }
          snapToRest()
        })
        .onFinalize((_event, success) => {
          if (!success) {
            translateY.value = reducedMotion
              ? withTiming(0, { duration: 100 })
              : withSpring(0, SNAP_SPRING)
          }
        }),
    [
      activePosition,
      detentsCount,
      dismissible,
      dragStartY,
      reducedMotion,
      requestCloseWithVelocity,
      setPosition,
      translateY,
    ]
  )

  useEffect(() => {
    if (Platform.OS !== 'android' || !mounted) return
    setKeyboardVisible(Keyboard.isVisible())
    const show = Keyboard.addListener('keyboardDidShow', () => setKeyboardVisible(true))
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboardVisible(false))
    return () => {
      show.remove()
      hide.remove()
    }
  }, [mounted])

  useEffect(() => {
    let effectIsActive = true

    if (open) {
      setPhase('visible')
      closeVelocityRef.current = 0
      cancelAnimation(translateY)
      cancelAnimation(backdropOpacity)
      translateY.value = height
      backdropOpacity.value = 0

      const handleOpenFinished = () => {
        if (!effectIsActive) return
        focus(titleRef.current ? titleRef : handleRef)
      }

      backdropOpacity.value = withTiming(1, { duration: reducedMotion ? 100 : 180 })
      translateY.value = reducedMotion
        ? withTiming(0, { duration: 120 }, (finished) => {
            'worklet'
            if (finished) runOnJS(handleOpenFinished)()
          })
        : withSpring(0, OPEN_SPRING, (finished) => {
            'worklet'
            if (finished) runOnJS(handleOpenFinished)()
          })
    } else if (phase === 'visible') {
      Keyboard.dismiss()
      cancelAnimation(translateY)
      cancelAnimation(backdropOpacity)

      const handleCloseFinished = () => {
        if (!effectIsActive || current.current.open) return
        const completeClose = () => {
          if (!effectIsActive || current.current.open || closeCompletion.current !== completeClose)
            return
          closeCompletion.current = null
          setPhase('closed')
          if (current.current.returnFocusRef) focus(current.current.returnFocusRef)
          current.current.onClosed?.()
        }
        closeCompletion.current = completeClose
        setPhase('dismissing')
        if (Platform.OS !== 'ios') requestAnimationFrame(completeClose)
      }

      const exitDuration = reducedMotion
        ? 100
        : closeVelocityRef.current > CLOSE_VELOCITY
          ? 140
          : 180
      backdropOpacity.value = withTiming(0, { duration: reducedMotion ? 90 : 150 })
      translateY.value = withTiming(
        height,
        { duration: exitDuration, easing: Easing.out(Easing.cubic) },
        (finished) => {
          'worklet'
          if (finished) runOnJS(handleCloseFinished)()
        }
      )
    }

    return () => {
      effectIsActive = false
      closeCompletion.current = null
      cancelAnimation(translateY)
      cancelAnimation(backdropOpacity)
    }
  }, [open])

  const dragRange = Math.max(
    1,
    points ? (availableHeight * activePoint) / 100 : availableHeight * 0.5
  )

  const backdropStyle = useAnimatedStyle(() => {
    const dragFade = interpolate(translateY.value, [0, dragRange], [1, 0], Extrapolation.CLAMP)
    return {
      opacity: backdropOpacity.value * dragFade,
    }
  })

  const sheetAnimatedStyle = useAnimatedStyle(() =>
    points
      ? {
          height: sheetHeight.value,
          transform: [{ translateY: translateY.value }],
        }
      : {
          maxHeight: availableHeight * 0.9,
          transform: [{ translateY: translateY.value }],
        }
  )

  if (!mounted && phase === 'closed') return null

  const overlayContent = (
    <KeyboardAvoidingView
      className="flex-1 justify-end"
      behavior="padding"
      enabled={Platform.OS !== 'android' || keyboardVisible}
    >
      <View
        className="flex-1 justify-end"
        onLayout={(event) => {
          const nextHeight = event.nativeEvent.layout.height
          if (points && Math.abs(availableHeight - nextHeight) > 1) {
            prevAvailableHeightRef.current = nextHeight
            sheetHeight.value = (nextHeight * activePoint) / 100
          }
          setAvailableHeight((previous) =>
            Math.abs(previous - nextHeight) > 1 ? nextHeight : previous
          )
        }}
      >
        <Animated.View className="absolute inset-0" style={backdropStyle}>
          <Pressable
            className="flex-1 bg-black/50"
            accessibilityRole={dismissible ? 'button' : undefined}
            accessibilityLabel={dismissible ? `Dismiss ${title ?? 'sheet'}` : undefined}
            onPress={requestClose}
            disabled={!dismissible}
          />
        </Animated.View>
        <Animated.View
          className="rounded-t-3xl border-t border-divider bg-surface"
          style={sheetAnimatedStyle}
          accessibilityViewIsModal
          importantForAccessibility="yes"
        >
          <GestureDetector gesture={panGesture}>
            <View>
              <Pressable
                ref={handleRef}
                className="h-touch items-center justify-center"
                accessibilityRole={dismissible ? 'button' : undefined}
                accessibilityLabel={dismissible ? `Dismiss ${title ?? 'sheet'}` : undefined}
                accessibilityState={{ expanded: open }}
                onPress={requestClose}
                disabled={!dismissible}
              >
                <View className="h-1 w-10 rounded-full bg-muted" />
              </Pressable>
            </View>
          </GestureDetector>
          <View
            className={`px-page ${points ? 'flex-1' : ''}`}
            style={{
              paddingBottom: insets.bottom + 20,
              paddingTop: activePoint === 100 ? insets.top : 0,
            }}
          >
            {title && (
              <Text
                ref={titleRef}
                {...(Platform.OS === 'web' ? { tabIndex: -1 as const } : {})}
                accessibilityRole="header"
                className="mb-field text-header font-dm-semibold text-foreground"
              >
                {title}
              </Text>
            )}
            <View className={points ? 'flex-1 gap-field' : 'gap-field'}>{children}</View>
          </View>
        </Animated.View>
      </View>
    </KeyboardAvoidingView>
  )

  return (
    <Modal
      visible={mounted}
      transparent
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={requestClose}
      onDismiss={() => closeCompletion.current?.()}
    >
      {mounted &&
        (Platform.OS !== 'web' ? (
          <GestureHandlerRootView style={{ flex: 1 }}>{overlayContent}</GestureHandlerRootView>
        ) : (
          overlayContent
        ))}
    </Modal>
  )
}
