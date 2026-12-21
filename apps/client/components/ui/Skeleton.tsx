import { useEffect } from 'react'
import { View, type ViewProps } from 'react-native'
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated'

type SkeletonBoxProps = Omit<ViewProps, 'children'> & {
  className?: string
}

export function SkeletonBox({ className = '', style, ...props }: SkeletonBoxProps) {
  const reducedMotion = useReducedMotion()
  const opacity = useSharedValue(0.6)

  useEffect(() => {
    if (reducedMotion) {
      opacity.value = 0.65
      return
    }
    opacity.value = withRepeat(
      withSequence(
        withTiming(0.32, { duration: 750, easing: Easing.inOut(Easing.ease) }),
        withTiming(0.72, { duration: 750, easing: Easing.inOut(Easing.ease) })
      ),
      -1,
      false
    )
  }, [opacity, reducedMotion])

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
  }))

  return (
    <Animated.View
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      className={`rounded-control bg-raised ${className}`}
      style={[animatedStyle, style]}
      {...props}
    />
  )
}

export function HomePlanSkeleton() {
  return (
    <View
      className="gap-[14px]"
      accessibilityRole="progressbar"
      accessibilityLabel="Loading your training plan"
    >
      {/* Weekly strip placeholder */}
      <View className="flex-row gap-[3px]">
        {Array.from({ length: 7 }, (_, index) => (
          <SkeletonBox key={index} className="h-[72px] flex-1 rounded-[22px]" />
        ))}
      </View>

      {/* Featured today card placeholder */}
      <View className="gap-[18px] rounded-[28px] border border-divider bg-surface p-[20px]">
        <View className="gap-2">
          <SkeletonBox className="h-3 w-24 rounded-full" />
          <SkeletonBox className="h-8 w-3/4 rounded-control" />
          <SkeletonBox className="h-4 w-1/2 rounded-full" />
        </View>
        <View className="flex-row items-center gap-2">
          <SkeletonBox className="h-[50px] flex-1 rounded-[18px]" />
          <SkeletonBox className="size-12 rounded-full" />
        </View>
      </View>
    </View>
  )
}

export function HistoryListSkeleton() {
  return (
    <View
      className="gap-field px-page py-compact"
      accessibilityRole="progressbar"
      accessibilityLabel="Loading workout history"
    >
      {Array.from({ length: 4 }, (_, index) => (
        <View
          key={index}
          className="gap-compact rounded-card border border-divider bg-surface p-card"
        >
          <View className="flex-row items-center justify-between gap-field">
            <SkeletonBox className="h-5 w-1/2 rounded-control" />
            <SkeletonBox className="h-4 w-16 rounded-full" />
          </View>
          <SkeletonBox className="h-3.5 w-2/3 rounded-full" />
        </View>
      ))}
    </View>
  )
}
