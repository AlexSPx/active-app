import { useCallback, useMemo, useRef, type ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import { UiText } from './Controls'

const DELETE_DISTANCE = 80
const GESTURE_SLOP = 12

export function SwipeToDeleteRow({
  children,
  onDelete,
  canDelete = true,
}: {
  children: ReactNode
  onDelete: () => void
  canDelete?: boolean
}) {
  const translateX = useSharedValue(0)
  const onDeleteRef = useRef(onDelete)
  onDeleteRef.current = onDelete
  const handleDelete = useCallback(() => onDeleteRef.current(), [])

  const gesture = useMemo(
    () =>
      Gesture.Pan()
        .enabled(canDelete)
        .activeOffsetX(-GESTURE_SLOP)
        .failOffsetY([-GESTURE_SLOP, GESTURE_SLOP])
        .onUpdate((event) => {
          translateX.value = Math.min(0, event.translationX)
        })
        .onEnd(() => {
          const shouldDelete = canDelete && translateX.value < -DELETE_DISTANCE
          translateX.value = withSpring(0)
          if (shouldDelete) runOnJS(handleDelete)()
        }),
    [canDelete, handleDelete, translateX]
  )

  const rowStyle = useAnimatedStyle(() => ({ transform: [{ translateX: translateX.value }] }))
  const deleteStyle = useAnimatedStyle(() => ({
    opacity: translateX.value < -GESTURE_SLOP ? 1 : 0,
  }))

  return (
    <View className="mb-compact overflow-hidden rounded-control">
      <Animated.View
        className="absolute inset-0 items-end justify-center rounded-control bg-destructive px-field"
        style={[StyleSheet.absoluteFill, deleteStyle]}
        pointerEvents="none"
        accessible={false}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <UiText textRole="buttonOnAccent">Delete</UiText>
      </Animated.View>
      <GestureDetector gesture={gesture}>
        <Animated.View style={rowStyle}>{children}</Animated.View>
      </GestureDetector>
    </View>
  )
}
