import type { ViewInstance } from 'react-native'
import { useRef, useState } from 'react'
import { Pressable, ScrollView, useWindowDimensions, View } from 'react-native'
import Svg, { Circle } from 'react-native-svg'
import { Button, UiText } from '../../../components/ui/Controls'
import { CadenceOverlay } from '../../../components/ui/CadenceOverlay'
import { Check, ChevronDown, ChevronRight, Dumbbell, Play } from '../../../components/ui/icons'
import { useCadenceColors } from '../../../components/ui/useCadenceColors'
import { workoutBanner } from '../../../types/workoutBanner'
import { bannerColors, WorkoutBannerArt } from '../../workouts/components/WorkoutBannerArt'
import type { WorkoutRecord } from '../../../types/api'
import type { TrainingHomeWeekPlan } from '../hooks/useTrainingHomeController'

type FlexibleRoutineViewProps = {
  plan: Extract<TrainingHomeWeekPlan, { kind: 'flexible' }>
  onOpenWorkout: (workoutId: string) => void
  onOpenRecord: (record: WorkoutRecord) => void
  onManageRoutine: () => void
  isWorkoutRunning: boolean
  onResume: () => void
  recordsError: string | null
  onRetryRecords: () => Promise<void>
}

export function FlexibleRoutineView({
  plan,
  onOpenWorkout,
  onOpenRecord,
  onManageRoutine,
  isWorkoutRunning,
  onResume,
  recordsError,
  onRetryRecords,
}: FlexibleRoutineViewProps) {
  const colors = useCadenceColors()
  const compact = useWindowDimensions().width <= 365
  const [chooserOpen, setChooserOpen] = useState(false)
  const [completedExpanded, setCompletedExpanded] = useState(false)
  const actionRef = useRef<ViewInstance>(null)
  const pendingNavigation = useRef<(() => void) | null>(null)
  const remaining = plan.workouts.filter((item) => !item.completedRecord)
  const completed = plan.workouts.filter((item) => item.completedRecord)
  const complete = plan.completedCount !== null && remaining.length === 0
  const featured =
    plan.completedCount === null || isWorkoutRunning
      ? []
      : remaining.flatMap(({ id, workout }) => (workout ? [{ id, workout }] : [])).slice(0, 2)
  const openChooser = () => {
    setCompletedExpanded(false)
    setChooserOpen(true)
  }

  const navigateAfterClose = (navigate: () => void) => {
    pendingNavigation.current = navigate
    setChooserOpen(false)
  }

  return (
    <View style={{ gap: 3 }}>
      <View className="gap-field rounded-card bg-surface px-field py-2">
        <Pressable
          className="min-h-touch flex-row items-center gap-3 active:opacity-75"
          accessibilityRole="button"
          accessibilityLabel={`Manage routine ${plan.routineName}`}
          onPress={onManageRoutine}
        >
          <View
            accessibilityRole="progressbar"
            accessibilityLabel="Weekly workouts completed"
            accessibilityValue={{
              min: 0,
              max: plan.workouts.length,
              now: plan.completedCount ?? undefined,
              text:
                plan.completedCount === null
                  ? 'Progress unavailable'
                  : `${plan.completedCount} of ${plan.workouts.length} complete`,
            }}
          >
            <Svg width={46} height={46} viewBox="0 0 64 64" aria-hidden>
              <Circle cx={32} cy={32} r={26} fill="none" stroke={colors.divider} strokeWidth={6} />
              <Circle
                cx={32}
                cy={32}
                r={26}
                fill="none"
                stroke={colors.accent}
                strokeWidth={6}
                strokeLinecap="round"
                strokeDasharray={`${2 * Math.PI * 26}`}
                strokeDashoffset={
                  2 *
                  Math.PI *
                  26 *
                  (1 -
                    Math.max(
                      0,
                      Math.min(1, (plan.completedCount ?? 0) / (plan.workouts.length || 1))
                    ))
                }
                rotation={-90}
                origin="32, 32"
              />
            </Svg>
          </View>
          <View className="min-w-0 flex-1">
            <UiText textRole="cardTitle" accessibilityRole="header">
              {plan.routineName}
            </UiText>
            <UiText textRole="caption">
              {plan.completedCount === null
                ? recordsError
                  ? 'Progress unavailable'
                  : 'Loading progress…'
                : `${plan.completedCount} of ${plan.workouts.length} complete this week`}
            </UiText>
          </View>
          <ChevronRight size={18} color={colors.muted} aria-hidden />
        </Pressable>
        {complete && (
          <UiText textRole="caption">
            All required workouts are complete. Your week resets Monday.
          </UiText>
        )}
        {featured.length === 0 && (
          <Button
            ref={actionRef}
            className="flex-row gap-compact"
            onPress={isWorkoutRunning ? onResume : openChooser}
          >
            {isWorkoutRunning ? (
              <Play size={18} color={colors.onAccent} aria-hidden />
            ) : (
              <Dumbbell size={18} color={colors.onAccent} aria-hidden />
            )}
            <UiText textRole="buttonOnAccent">
              {isWorkoutRunning
                ? 'Resume workout'
                : complete
                  ? 'View this week'
                  : 'Choose a workout'}
            </UiText>
          </Button>
        )}
      </View>
      {featured.length > 0 && (
        <View>
          <View className="flex-row items-center justify-between gap-2">
            <UiText textRole="bodyEmphasis" className="min-w-0 flex-1">
              Choose any order
            </UiText>
            <Pressable
              ref={actionRef}
              className="min-h-touch flex-row items-center gap-1 active:opacity-75"
              accessibilityRole="button"
              accessibilityLabel={`View all ${plan.workouts.length} workouts`}
              onPress={openChooser}
            >
              <UiText textRole="captionEmphasis" style={{ color: colors.accent }}>
                View all {plan.workouts.length}
              </UiText>
              <ChevronRight size={16} color={colors.accent} aria-hidden />
            </Pressable>
          </View>
          <View style={{ gap: 10 }}>
            {featured.map(({ id, workout }) => {
              const banner = workoutBanner(workout.workoutTemplate.bannerId)
              const palette = bannerColors(banner)
              const ink = banner === 'none' ? colors.foreground : palette.ink
              const exercises = workout.workoutTemplate.exercises
              const sets = exercises.reduce(
                (count, exercise) =>
                  count +
                  (exercise.category === 'CARDIO' ||
                  exercise.coachPrescription?.sets[0]?.kind === 'timed'
                    ? (exercise.durationSeconds?.length ?? 0)
                    : (exercise.reps?.length ?? 0)),
                0
              )
              const summary = `${exercises.length} ${exercises.length === 1 ? 'exercise' : 'exercises'} · ${sets} ${sets === 1 ? 'set' : 'sets'}`
              return (
                <Pressable
                  key={id}
                  className="relative justify-center overflow-hidden bg-surface active:opacity-75"
                  style={{
                    minHeight: compact ? 84 : 90,
                    borderRadius: 22,
                    paddingHorizontal: compact ? 14 : 18,
                    paddingVertical: 8,
                    backgroundColor: banner === 'none' ? undefined : palette.paper,
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`Preview ${workout.title}`}
                  accessibilityHint={summary}
                  onPress={() => onOpenWorkout(id)}
                >
                  {banner !== 'none' && (
                    <View
                      pointerEvents="none"
                      style={{
                        position: 'absolute',
                        width:
                          banner === 'kettlebell' ? (compact ? 104 : 114) : compact ? 125 : 144,
                        height:
                          banner === 'kettlebell' ? (compact ? 114 : 130) : compact ? 142 : 160,
                        top: banner === 'kettlebell' ? -12 : -27,
                        right: banner === 'kettlebell' ? -4 : -20,
                      }}
                      accessibilityElementsHidden
                      importantForAccessibility="no-hide-descendants"
                    >
                      <WorkoutBannerArt banner={banner} thumbnail />
                    </View>
                  )}
                  <View style={{ maxWidth: banner === 'none' ? '100%' : '65%', gap: 3 }}>
                    <View className="flex-row items-center gap-1">
                      <UiText
                        textRole="featuredTitle"
                        className="min-w-0 shrink"
                        numberOfLines={2}
                        style={{
                          color: ink,
                          fontSize: compact ? 21 : 24,
                          lineHeight: compact ? 25 : 28,
                          letterSpacing: -1,
                        }}
                      >
                        {workout.title}
                      </UiText>
                      <ChevronRight size={18} color={ink} aria-hidden />
                    </View>
                    <UiText
                      textRole="bodyEmphasis"
                      style={{ color: ink, fontSize: compact ? 12 : 13 }}
                    >
                      {summary}
                    </UiText>
                  </View>
                </Pressable>
              )
            })}
          </View>
        </View>
      )}
      <CadenceOverlay
        open={chooserOpen}
        onOpenChange={setChooserOpen}
        title={complete ? 'This week' : 'Choose a workout'}
        returnFocusRef={actionRef}
        onClosed={() => {
          const navigate = pendingNavigation.current
          pendingNavigation.current = null
          navigate?.()
        }}
      >
        <ScrollView showsVerticalScrollIndicator={false}>
          {plan.completedCount === null ? (
            <View className="gap-field">
              <UiText textRole="bodyMuted">
                {recordsError ? 'Could not load weekly progress.' : 'Loading weekly progress…'}
              </UiText>
              {recordsError && (
                <Button variant="secondary" onPress={() => void onRetryRecords()}>
                  Try again
                </Button>
              )}
            </View>
          ) : (
            <>
              <UiText textRole="bodyMuted">
                {remaining.length} remaining this week. Choose any order.
              </UiText>
              {remaining.map(({ id, workout }) => (
                <Pressable
                  key={id}
                  className="min-h-touch flex-row items-center gap-field border-b border-divider py-field active:opacity-75"
                  accessibilityRole="button"
                  accessibilityLabel={`View workout ${workout?.title ?? 'Unavailable workout'}`}
                  accessibilityState={{ disabled: !workout }}
                  disabled={!workout}
                  onPress={() => navigateAfterClose(() => onOpenWorkout(id))}
                >
                  <UiText textRole="bodyEmphasis" className="min-w-0 flex-1">
                    {workout?.title ?? 'Unavailable workout'}
                  </UiText>
                  <ChevronRight size={18} color={colors.muted} aria-hidden />
                </Pressable>
              ))}
              {completed.length > 0 && (
                <View className="mt-field">
                  <Pressable
                    className="min-h-touch flex-row items-center gap-compact active:opacity-75"
                    accessibilityRole="button"
                    accessibilityLabel="Completed this week"
                    accessibilityState={{ expanded: completedExpanded }}
                    onPress={() => setCompletedExpanded(!completedExpanded)}
                  >
                    <Check size={18} color={colors.accent} aria-hidden />
                    <UiText textRole="bodyMuted" className="flex-1">
                      Completed this week
                    </UiText>
                    <UiText textRole="caption">{completed.length}</UiText>
                    {completedExpanded ? (
                      <ChevronDown size={18} color={colors.muted} aria-hidden />
                    ) : (
                      <ChevronRight size={18} color={colors.muted} aria-hidden />
                    )}
                  </Pressable>
                  {completedExpanded &&
                    completed.map(
                      ({ id, completedRecord }) =>
                        completedRecord && (
                          <Pressable
                            key={id}
                            className="min-h-touch flex-row items-center gap-field py-field active:opacity-75"
                            accessibilityRole="button"
                            accessibilityLabel={`View completed session ${completedRecord.workoutTitle}`}
                            onPress={() => navigateAfterClose(() => onOpenRecord(completedRecord))}
                          >
                            <UiText textRole="body" className="min-w-0 flex-1">
                              {completedRecord.workoutTitle}
                            </UiText>
                            <ChevronRight size={18} color={colors.muted} aria-hidden />
                          </Pressable>
                        )
                    )}
                </View>
              )}
            </>
          )}
        </ScrollView>
      </CadenceOverlay>
    </View>
  )
}
