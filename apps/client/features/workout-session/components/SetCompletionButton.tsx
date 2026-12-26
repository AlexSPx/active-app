import { useEffect, useRef } from 'react'
import { Pressable } from 'react-native'
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated'
import { Check } from '../../../components/ui/icons'
import { useCadenceColors } from '../../../components/ui'
import { useCSSVariable } from 'uniwind'

export function SetCompletionButton({
  completed,
  isNext,
  label,
  onPress,
}: {
  completed: boolean
  isNext: boolean
  label: string
  onPress: () => void
}) {
  const colors = useCadenceColors()
  const completionInk = useCSSVariable('--color-on-session-complete')
  const checkColor = typeof completionInk === 'string' ? completionInk : colors.onAccent
  const reducedMotion = useReducedMotion()
  const scale = useSharedValue(1)
  const prevCompleted = useRef(completed)

  useEffect(() => {
    if (completed && !prevCompleted.current && !reducedMotion) {
      scale.value = withSequence(
        withTiming(0.82, { duration: 45 }),
        withSpring(1.08, { damping: 12, stiffness: 380, mass: 0.7 }),
        withSpring(1, { damping: 16, stiffness: 300, mass: 0.7 })
      )
    }
    prevCompleted.current = completed
  }, [completed, reducedMotion, scale])

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }))

  const handlePressIn = () => {
    if (!reducedMotion) {
      scale.value = withTiming(0.92, { duration: 60 })
    }
  }

  const handlePressOut = () => {
    if (!reducedMotion) {
      scale.value = withSpring(1, { damping: 16, stiffness: 320, mass: 0.7 })
    }
  }

  return (
    <Pressable
      className="h-touch w-touch items-center justify-center rounded-full active:opacity-70 focus:border focus:border-accent"
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      aria-checked={completed}
      accessibilityState={{ checked: completed }}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      onPress={onPress}
    >
      <Animated.View
        style={animatedStyle}
        className={`size-[23px] items-center justify-center ${completed ? 'rounded-full bg-session-complete' : isNext ? 'rounded-[7px] border-2 border-accent' : 'rounded-full border-[1.5px] border-muted'}`}
      >
        {completed && <Check size={16} color={checkColor} aria-hidden />}
      </Animated.View>
    </Pressable>
  )
}
