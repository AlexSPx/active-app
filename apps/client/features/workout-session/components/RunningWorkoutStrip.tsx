import { useEffect } from 'react'
import { Pressable, View, type LayoutChangeEvent } from 'react-native'
import Animated, {
  FadeInDown,
  FadeOutDown,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated'
import { useRouter, useSegments } from 'expo-router'
import { UiText } from '../../../components/ui/Controls'
import { Clock } from '../../../components/ui/icons'
import { useCadenceColors } from '../../../components/ui/useCadenceColors'
import { formatSeconds, remainingSeconds, useSessionClock } from '../hooks/useSessionClock'
import { useRunningWorkoutStore, type RunningWorkout } from '../stores/runningWorkoutStore'

type RunningWorkoutStripProps = {
  placement?: 'tabs' | 'stack'
  onHeightChange?: (height: number) => void
}

export default function RunningWorkoutStrip({
  placement = 'tabs',
  ...props
}: RunningWorkoutStripProps) {
  const segments = useSegments()
  const section = segments[0]
  const workout = useRunningWorkoutStore((state) => state.runningWorkout)
  // Tabs reserve their own measured space. They can stay mounted under the stack.
  if (
    (section === '(tabs)') !== (placement === 'tabs') ||
    section === 'welcome' ||
    section === 'auth' ||
    segments.join('/') === 'workouts/session'
  )
    return null
  return workout ? <ActiveStrip {...props} workout={workout} /> : null
}

function ActiveStrip({
  workout,
  onHeightChange,
}: RunningWorkoutStripProps & { workout: RunningWorkout }) {
  const router = useRouter()
  const colors = useCadenceColors()
  const reducedMotion = typeof useReducedMotion === 'function' ? useReducedMotion() : false
  const pulse = useSharedValue(1)

  useEffect(() => {
    if (reducedMotion) {
      pulse.value = 1
      return
    }
    if (typeof withRepeat === 'function' && typeof withSequence === 'function') {
      pulse.value = withRepeat(
        withSequence(withTiming(0.35, { duration: 900 }), withTiming(1, { duration: 900 })),
        -1,
        false
      )
    }
  }, [pulse, reducedMotion])

  const liveDotStyle = useAnimatedStyle(() => ({
    opacity: pulse.value,
  }))

  const now = useSessionClock()
  const getElapsedTime = useRunningWorkoutStore((state) => state.getElapsedTime)
  const formattedElapsedTime = formatSeconds(Math.max(0, Math.floor(getElapsedTime() / 1000)))
  const { name: workoutName, exercises, rest } = workout
  const remaining = remainingSeconds(rest?.deadlineMs, now)
  const restingExercise =
    remaining > 0 &&
    exercises.find((exercise) => exercise.sessionSets.some((set) => set.id === rest?.setId))
  const exerciseName =
    (
      restingExercise ||
      exercises.find((exercise) => exercise.sessionSets.some((set) => !set.completed)) ||
      exercises[workout.currentExerciseIndex]
    )?.name ?? workoutName
  const sets = exercises.flatMap((exercise) => exercise.sessionSets)
  const completedSets = sets.filter((set) => set.completed).length
  const restText = remaining > 0 ? `Rest ${formatSeconds(remaining)}` : ''

  return (
    <Animated.View
      entering={reducedMotion ? undefined : FadeInDown?.duration?.(180)}
      exiting={reducedMotion ? undefined : FadeOutDown?.duration?.(140)}
    >
      <Pressable
        onLayout={(event: LayoutChangeEvent) => onHeightChange?.(event.nativeEvent.layout.height)}
        className="min-h-touch flex-row items-center gap-compact rounded-full bg-surface px-field py-2 hover:opacity-90 active:bg-raised focus:border-2 focus:border-accent"
        accessibilityRole="button"
        accessibilityLabel={`Resume ${workoutName}, workout in progress`}
        accessibilityHint="Opens the running workout session"
        accessibilityValue={{
          text: `${completedSets} of ${sets.length} sets complete. ${exerciseName}. ${formattedElapsedTime} elapsed. ${restText}`,
        }}
        onPress={() => router.push('/workouts/session')}
      >
        <Animated.View
          className="h-2 w-2 shrink-0 rounded-full bg-accent"
          style={liveDotStyle}
          aria-hidden
        />
        <UiText textRole="bodyEmphasis" className="min-w-0 flex-1" numberOfLines={1}>
          Resume · {exerciseName}
        </UiText>
        <View className="shrink-0 flex-row items-center gap-compact">
          <Clock size={12} color={colors.muted} aria-hidden />
          <UiText textRole="meta" className="text-muted" style={{ fontVariant: ['tabular-nums'] }}>
            {formattedElapsedTime}
          </UiText>
        </View>
        <UiText
          textRole="meta"
          className="shrink-0 text-muted"
          style={{ fontVariant: ['tabular-nums'] }}
        >
          {restText || `${completedSets}/${sets.length} sets`}
        </UiText>
      </Pressable>
    </Animated.View>
  )
}
