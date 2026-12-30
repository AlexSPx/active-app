import { CardActions } from '../../../components/ui/CardActions'
import { Pressable, useWindowDimensions, View } from 'react-native'
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated'
import { UiText } from '../../../components/ui/Controls'
import { useCadenceColors } from '../../../components/ui/useCadenceColors'
import { Play } from '../../../components/ui/icons'
import { ActionMenu } from '../../../components/ui/ActionMenu'
import { useCallback, memo, useMemo } from 'react'
import type { ApiWorkout } from '../../../types/api'
import { haptics } from '../../../utils/haptics'
import { TrainingBadge } from '../../../components/ui/TrainingBadge'
import { WorkoutEmblem } from './WorkoutEmblem'

const VISIBLE_EXERCISES = 4
const PRESS_SPRING = { damping: 18, stiffness: 420, mass: 0.7 }

export interface WorkoutCardProps {
  workout: ApiWorkout
  index?: number
  sessionLabel?: string
  onStartWorkout: (workout: ApiWorkout) => void
  isWorkoutRunning: boolean
  onResume?: () => void
  onEdit?: (workout: ApiWorkout) => void
  onDelete?: (workoutId: string) => void
  onPress?: (workout: ApiWorkout) => void
}

export const WorkoutCard = memo(function WorkoutCard({
  workout,
  index = 0,
  sessionLabel,
  onStartWorkout,
  isWorkoutRunning,
  onResume,
  onEdit,
  onDelete,
  onPress,
}: WorkoutCardProps) {
  const handleStartWorkout = useCallback(() => {
    if (isWorkoutRunning || !workout.workoutTemplate.exercises.length) return
    haptics.medium()
    onStartWorkout(workout)
  }, [isWorkoutRunning, onStartWorkout, workout])

  const handleOpen = useCallback(() => {
    if (onPress) onPress(workout)
  }, [onPress, workout])

  const summary = useMemo(() => {
    const { exercises } = workout.workoutTemplate
    let totalSets = 0
    for (const exercise of exercises) {
      totalSets +=
        exercise.category === 'CARDIO' || exercise.coachPrescription?.sets[0]?.kind === 'timed'
          ? (exercise.durationSeconds?.length ?? 0)
          : (exercise.reps?.length ?? 0)
    }
    const names = exercises
      .slice(0, VISIBLE_EXERCISES)
      .map((exercise) => exercise.exerciseTitle?.trim() || exercise.exerciseId.replace(/_/g, ' '))
    if (exercises.length > VISIBLE_EXERCISES)
      names.push(`+${exercises.length - VISIBLE_EXERCISES} more`)
    return {
      counts: `${exercises.length} ${exercises.length === 1 ? 'exercise' : 'exercises'} · ${totalSets} ${totalSets === 1 ? 'set' : 'sets'}`,
      names: names.join(', '),
    }
  }, [workout.workoutTemplate])

  const compact = useWindowDimensions().width <= 365
  const colors = useCadenceColors()
  const reducedMotion = useReducedMotion()
  const ctaScale = useSharedValue(1)
  const ctaAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: ctaScale.value }],
  }))
  const action = {
    disabled: isWorkoutRunning ? !onResume : !workout.workoutTemplate.exercises.length,
    onPress: isWorkoutRunning && onResume ? onResume : handleStartWorkout,
    accessibilityLabel: isWorkoutRunning
      ? onResume
        ? 'Resume workout'
        : 'Workout in Progress'
      : 'Start workout',
  }
  const handleCtaPressIn = useCallback(() => {
    if (action.disabled || reducedMotion) return
    ctaScale.value = withSpring(0.98, PRESS_SPRING)
  }, [action.disabled, ctaScale, reducedMotion])
  const handleCtaPressOut = useCallback(() => {
    if (reducedMotion) return
    ctaScale.value = withSpring(1, PRESS_SPRING)
  }, [ctaScale, reducedMotion])
  const preview = {
    onPress: onPress ? handleOpen : undefined,
    disabled: !onPress,
    accessibilityRole: onPress ? ('button' as const) : undefined,
    accessibilityLabel: onPress ? `View workout ${workout.title}` : undefined,
    accessibilityHint: onPress ? `${summary.counts}. ${summary.names}` : undefined,
  }

  const managementActions = [
    ...(onEdit ? [{ label: 'Edit', onPress: () => onEdit(workout) }] : []),
    ...(onDelete
      ? [{ label: 'Delete', destructive: true, onPress: () => onDelete(workout.id) }]
      : []),
  ]
  const startActions = action.disabled
    ? []
    : [{ label: action.accessibilityLabel, onPress: action.onPress }]
  const withActions = (card: React.ReactElement) => (
    <CardActions
      id={workout.id}
      title={workout.title}
      subtitle={summary.counts}
      detail={summary.names}
      actions={[
        ...(onPress ? [{ label: 'View workout', onPress: handleOpen }] : []),
        ...startActions,
        ...managementActions,
      ]}
      swipeActions={managementActions.length ? managementActions : startActions}
    >
      {card}
    </CardActions>
  )

  if (sessionLabel !== undefined) {
    const size = compact ? 69 : 86
    return withActions(
      <View className="gap-2 overflow-hidden rounded-[17px] bg-featured px-[15px] py-[13px]">
        <WorkoutEmblem size={size} />
        <Pressable
          {...preview}
          className="gap-[2px] active:opacity-75"
          style={{ marginRight: size }}
        >
          <UiText textRole="caption" style={{ color: colors.onFeatured }}>
            {sessionLabel}
          </UiText>
          <UiText textRole="sectionHeading" style={{ color: colors.onFeatured }}>
            {workout.title}
          </UiText>
          <UiText textRole="caption" style={{ color: colors.onFeatured }}>
            {summary.counts}
          </UiText>
        </Pressable>
        <Animated.View style={ctaAnimatedStyle} className="mt-1 self-start">
          <Pressable
            {...action}
            accessibilityRole="button"
            accessibilityState={{ disabled: action.disabled }}
            onPressIn={handleCtaPressIn}
            onPressOut={handleCtaPressOut}
            hitSlop={4}
            className="min-h-9 flex-row items-center gap-[6px] rounded-full bg-accent px-[15px] active:opacity-80 disabled:opacity-60"
          >
            <Play size={14} color={colors.onAccent} aria-hidden />
            <UiText textRole="buttonOnAccent">{action.accessibilityLabel}</UiText>
          </Pressable>
        </Animated.View>
      </View>
    )
  }

  const badge = <TrainingBadge index={index} />

  return withActions(
    <View className="min-h-[55px] flex-row items-center gap-3 py-[4px]">
      {onEdit || onDelete ? (
        <View className="-mx-[5px]">
          <ActionMenu
            label={`More actions for ${workout.title}`}
            trigger={badge}
            onOpen={() => haptics.light()}
            actions={managementActions}
          />
        </View>
      ) : (
        badge
      )}
      <Pressable
        {...preview}
        className="min-h-touch min-w-0 flex-1 justify-center gap-[2px] py-1 active:opacity-75"
      >
        <UiText textRole="bodyEmphasis" numberOfLines={2}>
          {workout.title}
        </UiText>
        <UiText textRole="caption" tabular>
          {summary.counts}
        </UiText>
      </Pressable>
      {!action.disabled && (
        <Pressable
          {...action}
          accessibilityRole="button"
          accessibilityLabel={`${action.accessibilityLabel}: ${workout.title}`}
          className="size-action items-center justify-center active:opacity-75"
        >
          <View className="size-[34px] items-center justify-center rounded-[13px] bg-raised">
            <Play size={16} color={colors.accent} aria-hidden />
          </View>
        </Pressable>
      )}
    </View>
  )
})
