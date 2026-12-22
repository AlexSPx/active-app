import type { ViewInstance } from 'react-native'
import { useRef, useState } from 'react'
import { Pressable, ScrollView, View } from 'react-native'
import Svg, { Circle } from 'react-native-svg'
import { Button, UiText } from '../../../components/ui/Controls'
import { CadenceOverlay } from '../../../components/ui/CadenceOverlay'
import { Check, ChevronDown, ChevronRight, Dumbbell, Play } from '../../../components/ui/icons'
import { useCadenceColors } from '../../../components/ui/useCadenceColors'
import { WorkoutCard } from '../../workouts/components/WorkoutCard'
import type { ApiWorkout, WorkoutRecord } from '../../../types/api'
import type { TrainingHomeWeekPlan } from '../hooks/useTrainingHomeController'

type FlexibleRoutineViewProps = {
  plan: Extract<TrainingHomeWeekPlan, { kind: 'flexible' }>
  onStartWorkout: (workout: ApiWorkout) => void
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
  onStartWorkout,
  onOpenWorkout,
  onOpenRecord,
  onManageRoutine,
  isWorkoutRunning,
  onResume,
  recordsError,
  onRetryRecords,
}: FlexibleRoutineViewProps) {
  const colors = useCadenceColors()
  const [chooserOpen, setChooserOpen] = useState(false)
  const [completedExpanded, setCompletedExpanded] = useState(false)
  const actionRef = useRef<ViewInstance>(null)
  const pendingNavigation = useRef<(() => void) | null>(null)
  const remaining = plan.workouts.filter((item) => !item.completedRecord)
  const completed = plan.workouts.filter((item) => item.completedRecord)
  const complete = plan.completedCount !== null && remaining.length === 0
  const featured =
    plan.completedCount === null || isWorkoutRunning
      ? undefined
      : remaining.find((item) => item.workout?.workoutTemplate.exercises.length)?.workout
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
      <View className="flex-row items-center gap-field">
        <Pressable
          className="min-h-touch min-w-0 flex-1 flex-row items-center gap-3 active:opacity-75"
          accessibilityRole="button"
          accessibilityLabel={`Manage routine ${plan.routineName}`}
          onPress={onManageRoutine}
        >
          <UiText textRole="cardTitle" accessibilityRole="header" className="min-w-0 flex-1">
            {plan.routineName}
          </UiText>
          <View className="shrink flex-row flex-wrap items-center justify-end gap-1">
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
              <Svg width={20} height={20} viewBox="0 0 64 64" aria-hidden>
                <Circle
                  cx={32}
                  cy={32}
                  r={26}
                  fill="none"
                  stroke={colors.divider}
                  strokeWidth={6}
                />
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
            <UiText textRole="captionEmphasis">
              {plan.completedCount === null
                ? recordsError
                  ? 'Progress unavailable'
                  : 'Loading progress…'
                : `${plan.completedCount}/${plan.workouts.length}`}
            </UiText>
          </View>
          <ChevronRight size={18} color={colors.muted} aria-hidden />
        </Pressable>
        {(featured || (complete && !isWorkoutRunning)) && (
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
        )}
      </View>
      {!featured && (isWorkoutRunning || !complete) && (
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
            {isWorkoutRunning ? 'Resume workout' : 'Choose a workout'}
          </UiText>
        </Button>
      )}
      {featured && (
        <WorkoutCard
          workout={featured}
          sessionLabel="Up next"
          onStartWorkout={onStartWorkout}
          isWorkoutRunning={isWorkoutRunning}
          onPress={() => onOpenWorkout(featured.id)}
        />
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
                <View key={id} className="flex-row items-center gap-field border-b border-divider">
                  <Pressable
                    className="min-h-touch flex-1 flex-row items-center gap-field py-field active:opacity-75"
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
                  {workout && workout.workoutTemplate.exercises.length > 0 && !isWorkoutRunning && (
                    <Button
                      shape="pill"
                      density="compact"
                      className="size-touch"
                      accessibilityLabel={`Start workout: ${workout.title}`}
                      onPress={() => navigateAfterClose(() => onStartWorkout(workout))}
                    >
                      <Play size={16} color={colors.onAccent} aria-hidden />
                    </Button>
                  )}
                </View>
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
