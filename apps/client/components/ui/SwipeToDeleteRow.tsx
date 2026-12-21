import { useCallback, useMemo, useRef, type ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import { UiText } from './Controls'
import { haptics } from '../../utils/haptics'

const DELETE_DISTANCE = 80
const GESTURE_SLOP = 12
const LABEL_POP_SPRING = { damping: 14, stiffness: 320, mass: 0.6 }

export function SwipeToDeleteRow({
  children,
  onDelete,
  canDelete = true,
  presentation = 'setRow',
}: {
  children: ReactNode
  onDelete: () => void
  canDelete?: boolean
  presentation?: 'setRow' | 'exerciseHeader'
}) {
  const header = presentation === 'exerciseHeader'
  const reducedMotion = useReducedMotion()
  const translateX = useSharedValue(0)
  const armed = useSharedValue(false)
  const onDeleteRef = useRef(onDelete)
  onDeleteRef.current = onDelete
  const handleDelete = useCallback(() => onDeleteRef.current(), [])
  const triggerHaptic = useCallback(() => haptics.medium(), [])

  const gesture = useMemo(
    () =>
      Gesture.Pan()
        .enabled(canDelete)
        .activeOffsetX(-GESTURE_SLOP)
        .failOffsetY([-GESTURE_SLOP, GESTURE_SLOP])
        .onUpdate((event) => {
          const nextX = Math.min(0, event.translationX)
          translateX.value = nextX
          const isArmed = nextX < -DELETE_DISTANCE
          if (isArmed && !armed.value) {
            armed.value = true
            runOnJS(triggerHaptic)()
          } else if (!isArmed && armed.value) {
            armed.value = false
          }
        })
        .onEnd(() => {
          const shouldDelete = canDelete && translateX.value < -DELETE_DISTANCE
          armed.value = false
          translateX.value = withSpring(0)
          if (shouldDelete) runOnJS(handleDelete)()
        })
        .onFinalize((_event, success) => {
          armed.value = false
          if (!success) translateX.value = withSpring(0)
        }),
    [armed, canDelete, handleDelete, translateX, triggerHaptic]
  )

  const rowStyle = useAnimatedStyle(() => ({ transform: [{ translateX: translateX.value }] }))
  const deleteStyle = useAnimatedStyle(() => ({
    opacity: translateX.value < -GESTURE_SLOP ? 1 : 0,
  }))
  const labelStyle = useAnimatedStyle(() => ({
    transform: [
      {
        scale: reducedMotion
          ? armed.value
            ? 1.08
            : 1
          : withSpring(armed.value ? 1.08 : 1, LABEL_POP_SPRING),
      },
    ],
  }))

  return (
    <View
      className={
        header ? 'overflow-hidden rounded-t-[20px]' : 'mb-compact overflow-hidden rounded-control'
      }
    >
      <Animated.View
        className="absolute inset-0 items-end justify-center rounded-control bg-destructive px-field"
        style={[StyleSheet.absoluteFill, deleteStyle]}
        pointerEvents="none"
        accessible={false}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <Animated.View style={labelStyle}>
          <UiText textRole="buttonOnAccent">{header ? 'Remove exercise' : 'Delete'}</UiText>
        </Animated.View>
      </Animated.View>
      <GestureDetector gesture={gesture} touchAction={header ? 'pan-y' : undefined}>
        <Animated.View style={rowStyle}>{children}</Animated.View>
      </GestureDetector>
    </View>
  )
}
