import type { ViewInstance } from 'react-native'
import { useRef, useState } from 'react'
import { Pressable, ScrollView, View } from 'react-native'
import Svg, { Circle } from 'react-native-svg'
import { Button, UiText } from '../../../components/ui/Controls'
import { CadenceOverlay } from '../../../components/ui/CadenceOverlay'
import {
  CalendarCheck,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Dumbbell,
  Play,
} from '../../../components/ui/icons'
import { useCadenceColors } from '../../../components/ui/useCadenceColors'
import { WorkoutCard } from '../../workouts/components/WorkoutCard'
import { parseServerUtcDate } from '../../../utils/date'
import type { ApiWorkout, WorkoutRecord } from '../../../types/api'
import type { TrainingHomeWeekPlan } from '../hooks/useTrainingHomeController'

const completedDateFormatter = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'long',
})

type FlexibleRoutineViewProps = {
  plan: Extract<TrainingHomeWeekPlan, { kind: 'flexible' }>
  runningWorkout?: ApiWorkout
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
  runningWorkout,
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
    <View className="gap-2">
      <View className="flex-row items-center justify-between gap-2">
        <Pressable
          className="min-h-touch min-w-0 flex-1 flex-row items-center gap-2 active:opacity-75"
          accessibilityRole="button"
          accessibilityLabel={`Manage routine ${plan.routineName}`}
          onPress={onManageRoutine}
        >
          <UiText textRole="rowTitle" accessibilityRole="header" className="shrink" numberOfLines={1}>
            {plan.routineName}
          </UiText>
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
            <Svg width={21} height={21} viewBox="0 0 64 64" aria-hidden>
              <Circle
                cx={32}
                cy={32}
                r={26}
                fill="none"
                stroke={colors.divider}
                strokeWidth={7}
              />
              <Circle
                cx={32}
                cy={32}
                r={26}
                fill="none"
                stroke={colors.accent}
                strokeWidth={7}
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
          <UiText textRole="captionEmphasis" tabular>
            {plan.completedCount === null
              ? recordsError
                ? 'Progress unavailable'
                : 'Loading progress…'
              : `${plan.completedCount}/${plan.workouts.length}`}
          </UiText>
          <ChevronRight size={14} color={colors.muted} aria-hidden />
        </Pressable>
        {!isWorkoutRunning && (featured || complete) && (
          <Pressable
            ref={actionRef}
            className="min-h-touch shrink-0 flex-row items-center gap-1 active:opacity-75"
            accessibilityRole="button"
            accessibilityLabel={`View all ${plan.workouts.length} workouts`}
            onPress={openChooser}
          >
            <UiText textRole="captionEmphasis" style={{ color: colors.accent }}>
              View all {plan.workouts.length}
            </UiText>
            <ChevronDown size={14} color={colors.accent} aria-hidden />
          </Pressable>
        )}
      </View>
      {isWorkoutRunning ? (
        runningWorkout ? (
          <WorkoutCard
            workout={runningWorkout}
            sessionLabel="In progress"
            onStartWorkout={onStartWorkout}
            isWorkoutRunning
            onResume={onResume}
            onPress={() => onOpenWorkout(runningWorkout.id)}
          />
        ) : (
          <Button ref={actionRef} className="flex-row gap-compact" onPress={onResume}>
            <Play size={18} color={colors.onAccent} aria-hidden />
            <UiText textRole="buttonOnAccent">Resume workout</UiText>
          </Button>
        )
      ) : featured ? (
        <WorkoutCard
          workout={featured}
          sessionLabel="Up next"
          onStartWorkout={onStartWorkout}
          isWorkoutRunning={false}
          onPress={() => onOpenWorkout(featured.id)}
        />
      ) : complete ? (
        <View className="gap-1 rounded-[17px] bg-featured px-[15px] py-[13px]">
          <View className="flex-row items-center justify-between gap-2">
            <UiText
              textRole="sectionHeading"
              accessibilityRole="header"
              className="min-w-0 flex-1"
              style={{ color: colors.onFeatured }}
            >
              Weekly goal reached
            </UiText>
            <CalendarCheck size={24} color={colors.onFeatured} aria-hidden />
          </View>
          <UiText textRole="caption" style={{ color: colors.onFeatured }}>
            All {plan.workouts.length}{' '}
            {plan.workouts.length === 1 ? 'workout' : 'workouts'} complete this week.
          </UiText>
          <Button
            shape="pill"
            onPress={openChooser}
            className="mt-2 min-h-9 self-start px-[15px]"
          >
            <UiText textRole="buttonOnAccent">View workouts</UiText>
          </Button>
        </View>
      ) : (
        <Button ref={actionRef} className="flex-row gap-compact" onPress={openChooser}>
          <Dumbbell size={18} color={colors.onAccent} aria-hidden />
          <UiText textRole="buttonOnAccent">Choose a workout</UiText>
        </Button>
      )}
      <CadenceOverlay
        open={chooserOpen}
        onOpenChange={setChooserOpen}
        title={plan.routineName}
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
              {remaining.length > 0 && (
                <>
                  <UiText textRole="captionEmphasis" accessibilityRole="header" className="mb-1">
                    Remaining this week
                  </UiText>
                  {remaining.map(({ id, workout }) => {
                    const exerciseCount = workout?.workoutTemplate.exercises.length ?? 0
                    return (
                      <View
                        key={id}
                        className="flex-row items-center gap-2 border-b border-divider"
                      >
                        <Pressable
                          className="min-h-[55px] flex-1 flex-row items-center gap-3 py-[6px] active:opacity-75"
                          accessibilityRole="button"
                          accessibilityLabel={`View workout ${workout?.title ?? 'Unavailable workout'}`}
                          accessibilityState={{ disabled: !workout }}
                          disabled={!workout}
                          onPress={() => navigateAfterClose(() => onOpenWorkout(id))}
                        >
                          <View className="size-[34px] items-center justify-center rounded-full bg-featured">
                            <Dumbbell size={18} color={colors.onFeatured} aria-hidden />
                          </View>
                          <View className="min-w-0 flex-1">
                            <UiText textRole="bodyEmphasis" numberOfLines={1}>
                              {workout?.title ?? 'Unavailable workout'}
                            </UiText>
                            {workout && (
                              <UiText textRole="caption">
                                {exerciseCount} {exerciseCount === 1 ? 'exercise' : 'exercises'}
                              </UiText>
                            )}
                          </View>
                        </Pressable>
                        {workout && exerciseCount > 0 && !isWorkoutRunning && (
                          <Pressable
                            className="size-action items-center justify-center active:opacity-75"
                            accessibilityRole="button"
                            accessibilityLabel={`Start workout: ${workout.title}`}
                            onPress={() => navigateAfterClose(() => onStartWorkout(workout))}
                          >
                            <View className="size-[34px] items-center justify-center rounded-[13px] bg-raised">
                              <Play size={16} color={colors.accent} aria-hidden />
                            </View>
                          </Pressable>
                        )}
                      </View>
                    )
                  })}
                </>
              )}
              {completed.length > 0 && (
                <View className={remaining.length > 0 ? 'mt-2' : ''}>
                  <Pressable
                    className={`min-h-[52px] flex-row items-center justify-between gap-2 active:opacity-75 ${completedExpanded ? '' : 'border-b border-divider'}`}
                    accessibilityRole="button"
                    accessibilityLabel="Completed this week"
                    accessibilityState={{ expanded: completedExpanded }}
                    onPress={() => setCompletedExpanded(!completedExpanded)}
                  >
                    <UiText textRole="bodyEmphasis">
                      Completed this week ({completed.length})
                    </UiText>
                    {completedExpanded ? (
                      <ChevronUp size={16} color={colors.muted} aria-hidden />
                    ) : (
                      <ChevronDown size={16} color={colors.muted} aria-hidden />
                    )}
                  </Pressable>
                  {completedExpanded &&
                    completed.map(
                      ({ id, completedRecord }, index) =>
                        completedRecord && (
                          <Pressable
                            key={id}
                            className={`min-h-[55px] flex-row items-center gap-3 py-[6px] active:opacity-75 ${index < completed.length - 1 ? 'border-b border-divider' : ''}`}
                            accessibilityRole="button"
                            accessibilityLabel={`View completed session ${completedRecord.workoutTitle}`}
                            onPress={() => navigateAfterClose(() => onOpenRecord(completedRecord))}
                          >
                            <View className="size-[34px] items-center justify-center rounded-full bg-featured">
                              <Check size={18} color={colors.onFeatured} aria-hidden />
                            </View>
                            <View className="min-w-0 flex-1">
                              <UiText textRole="bodyEmphasis" numberOfLines={1}>
                                {completedRecord.workoutTitle}
                              </UiText>
                              <UiText textRole="caption">
                                {completedDateFormatter.format(
                                  parseServerUtcDate(completedRecord.createdAt)
                                )}
                              </UiText>
                            </View>
                            <ChevronRight size={16} color={colors.muted} aria-hidden />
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
