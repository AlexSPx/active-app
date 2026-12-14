import { Pressable, View, type LayoutChangeEvent } from 'react-native'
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
      <UiText textRole="bodyEmphasis" className="min-w-0 flex-1" numberOfLines={1}>
        Resume · {exerciseName}
      </UiText>
      <View className="shrink-0 flex-row items-center gap-compact">
        <Clock size={12} color={colors.muted} aria-hidden />
        <UiText textRole="meta" className="text-muted">
          {formattedElapsedTime}
        </UiText>
      </View>
      <UiText textRole="meta" className="shrink-0 text-muted">
        {restText || `${completedSets}/${sets.length} sets`}
      </UiText>
    </Pressable>
  )
}
