import { Pressable, useWindowDimensions, View } from 'react-native'
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated'
import Svg, { Path } from 'react-native-svg'
import { Button, UiText } from '../../../components/ui/Controls'
import { useCadenceColors } from '../../../components/ui/useCadenceColors'
import { Play } from '../../../components/ui/icons'
import { ActionMenu } from '../../../components/ui/ActionMenu'
import { useCallback, memo, useMemo } from 'react'
import type { ApiWorkout } from '../../../types/api'
import { haptics } from '../../../utils/haptics'
import { workoutBanner } from '../../../types/workoutBanner'
import { bannerColors, WorkoutBannerArt } from './WorkoutBannerArt'

const VISIBLE_EXERCISES = 4
const PRESS_SPRING = { damping: 18, stiffness: 420, mass: 0.7 }

export interface WorkoutCardProps {
  workout: ApiWorkout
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
  sessionLabel,
  onStartWorkout,
  isWorkoutRunning,
  onResume,
  onEdit,
  onDelete,
  onPress,
}: WorkoutCardProps) {
  const handleStartWorkout = useCallback(() => {
    if (isWorkoutRunning) return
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
  const previewScale = useSharedValue(1)
  const ctaAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: ctaScale.value }],
  }))
  const previewAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: previewScale.value }],
  }))
  const banner = workoutBanner(workout.workoutTemplate.bannerId)
  const palette = bannerColors(banner)
  const action = {
    disabled: isWorkoutRunning && !onResume,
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
  const handlePreviewPressIn = useCallback(() => {
    if (reducedMotion) return
    previewScale.value = withSpring(0.98, PRESS_SPRING)
  }, [previewScale, reducedMotion])
  const handlePreviewPressOut = useCallback(() => {
    if (reducedMotion) return
    previewScale.value = withSpring(1, PRESS_SPRING)
  }, [previewScale, reducedMotion])
  const preview = {
    onPress: onPress ? handleOpen : undefined,
    disabled: !onPress,
    accessibilityRole: onPress ? ('button' as const) : undefined,
    accessibilityLabel: onPress ? `View workout ${workout.title}` : undefined,
    accessibilityHint: onPress ? `${summary.counts}. ${summary.names}` : undefined,
  }

  if (sessionLabel !== undefined) {
    return (
      <View
        style={{
          backgroundColor: palette.paper,
          borderRadius: 28,
          padding: compact ? 16 : 20,
          gap: 18,
          overflow: 'hidden',
        }}
      >
        <WorkoutBannerArt banner={banner} compact={compact} />
        <Pressable
          {...preview}
          className="min-h-touch justify-center active:opacity-75"
          style={{ maxWidth: banner === 'none' ? '100%' : '65%', gap: 6 }}
        >
          <UiText
            textRole="captionEmphasis"
            style={{
              color: palette.muted,
              fontSize: 11,
              lineHeight: 15,
              letterSpacing: 1.1,
              textTransform: 'uppercase',
            }}
          >
            {sessionLabel}
          </UiText>
          <UiText
            textRole="featuredTitle"
            numberOfLines={2}
            style={{
              color: palette.ink,
              fontSize: compact ? 26 : 31,
              lineHeight: compact ? 28 : 33,
              letterSpacing: compact ? -1.6 : -2,
            }}
          >
            {workout.title}
          </UiText>
          <UiText
            textRole="bodyEmphasis"
            style={{
              color: palette.ink,
              fontSize: 13,
              lineHeight: 19,
              fontVariant: ['tabular-nums'],
            }}
          >
            {summary.counts}
          </UiText>
        </Pressable>
        <View className="flex-row items-center gap-2">
          <Animated.View style={ctaAnimatedStyle} className="min-w-0 flex-1">
            <Pressable
              {...action}
              onPressIn={handleCtaPressIn}
              onPressOut={handleCtaPressOut}
              accessibilityRole="button"
              accessibilityState={{ disabled: action.disabled }}
              className="min-w-0 flex-1 flex-row items-center justify-center gap-2 px-field py-field active:opacity-80"
              style={{
                minHeight: 50,
                borderRadius: 18,
                backgroundColor: palette.button,
                opacity: action.disabled ? 0.6 : 1,
              }}
            >
              <Play size={20} color="#f2fff9" aria-hidden />
              <UiText
                textRole="featuredButton"
                className="shrink text-center"
                style={{ color: '#f2fff9', fontSize: compact ? 14 : 16, lineHeight: 21 }}
              >
                {action.accessibilityLabel}
              </UiText>
            </Pressable>
          </Animated.View>
          {onPress && (
            <Animated.View style={previewAnimatedStyle}>
              <Pressable
                onPress={handleOpen}
                onPressIn={handlePreviewPressIn}
                onPressOut={handlePreviewPressOut}
                accessibilityRole="button"
                accessibilityLabel="Preview workout"
                className="size-12 items-center justify-center rounded-full active:opacity-75"
                style={{ backgroundColor: palette.light }}
              >
                <Svg width={21} height={21} viewBox="0 0 24 24" aria-hidden>
                  <Path
                    d="M8 5h13M8 12h13M8 19h13M3 5h.1M3 12h.1M3 19h.1"
                    stroke={palette.ink}
                    strokeWidth={2}
                    strokeLinecap="round"
                  />
                </Svg>
              </Pressable>
            </Animated.View>
          )}
        </View>
      </View>
    )
  }

  return (
    <View className="flex-row items-center gap-compact rounded-card bg-surface py-field pl-field pr-compact">
      <Pressable
        {...preview}
        className="min-h-touch min-w-0 flex-1 flex-row items-center gap-2 active:opacity-75"
      >
        {banner !== 'none' && (
          <View
            className="size-touch items-center justify-center overflow-hidden rounded-control"
            style={{ backgroundColor: palette.paper }}
          >
            <WorkoutBannerArt banner={banner} thumbnail />
          </View>
        )}
        <View className="min-w-0 flex-1 gap-compact">
          <UiText textRole="bodyEmphasis" numberOfLines={2}>
            {workout.title}
          </UiText>
          <UiText textRole="caption" style={{ fontVariant: ['tabular-nums'] }}>
            {summary.counts}
          </UiText>
        </View>
      </Pressable>
      <Button
        {...action}
        accessibilityLabel={action.accessibilityLabel + ': ' + workout.title}
        className="size-touch"
        density="compact"
      >
        <Play size={18} color={colors.onAccent} aria-hidden />
      </Button>
      {(onEdit || onDelete) && (
        <ActionMenu
          label={`More actions for ${workout.title}`}
          onOpen={() => haptics.light()}
          actions={[
            ...(onEdit ? [{ label: 'Edit', onPress: () => onEdit(workout) }] : []),
            ...(onDelete
              ? [{ label: 'Delete', destructive: true, onPress: () => onDelete(workout.id) }]
              : []),
          ]}
        />
      )}
    </View>
  )
})
