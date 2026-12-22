import { FirstWorkout } from '../../features/training/components/FirstWorkout'
import { WorkoutCard } from '../../features/workouts/components/WorkoutCard'
import { useTabContentInset } from '../../navigation/TabContentInset'
import { ScrollView, View } from 'react-native'
import { Button, UiText } from '../../components/ui/Controls'
import { ArrowRight, Plus } from '../../components/ui/icons'
import { useCadenceColors } from '../../components/ui/useCadenceColors'
import { ErrorDisplay } from '../../components/ui/ErrorDisplay'
import { HomePlanSkeleton } from '../../components/ui/Skeleton'
import { TodayView } from '../../components/TodayView'
import { FlexibleRoutineView } from '../../features/training/components/FlexibleRoutineView'
import { WeeklyView } from '../../components/WeeklyView'
import { TrainingWidgets } from '../../features/training/components/TrainingWidgets'
import { useTrainingHomeController } from '../../features/training/hooks/useTrainingHomeController'

export default function HomeScreen() {
  const bottomInset = useTabContentInset()
  const home = useTrainingHomeController()
  const colors = useCadenceColors()

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentInsetAdjustmentBehavior="automatic"
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{ paddingBottom: bottomInset }}
    >
      <View className="mx-auto w-full max-w-3xl gap-[10px] px-page pb-section">
        <View className="flex-row flex-wrap items-center justify-between gap-compact">
          <UiText textRole="caption">{home.todayLabel}</UiText>
          {!!home.weeklyProgress && (
            <UiText textRole="captionEmphasis" style={{ color: colors.accent }}>
              {home.weeklyProgress}
            </UiText>
          )}
        </View>

        {home.state.kind === 'loading' ? (
          <HomePlanSkeleton />
        ) : home.state.kind === 'error' ? (
          <ErrorDisplay
            title="Failed to load your plan"
            message={home.state.message}
            onRetry={() => void home.retry()}
          />
        ) : home.state.kind === 'setup' ? (
          <View className="gap-section">
            {home.quickWorkout ? (
              <WorkoutCard
                workout={home.quickWorkout}
                sessionLabel="Ready to train"
                onStartWorkout={home.startWorkout}
                isWorkoutRunning={home.isWorkoutRunning}
                onResume={home.resumeWorkout}
                onPress={() => home.quickWorkout && home.openWorkout(home.quickWorkout.id)}
              />
            ) : home.isWorkoutRunning ? (
              <Button onPress={home.resumeWorkout}>Resume workout</Button>
            ) : (
              <FirstWorkout onStart={home.startWorkout} />
            )}
            <View className="gap-field rounded-card bg-raised p-card">
              <View className="gap-compact">
                <UiText textRole="cardTitle" accessibilityRole="header">
                  {home.state.setup.title}
                </UiText>
              </View>
              <Button
                variant="secondary"
                onPress={home.state.setup.onAction}
                className="flex-row gap-compact"
              >
                {home.state.setup.kind === 'choose-routine' ? (
                  <ArrowRight size={18} color={colors.accent} aria-hidden />
                ) : (
                  <Plus size={18} color={colors.accent} aria-hidden />
                )}
                <UiText textRole="captionOnSecondary" className="shrink">
                  {home.state.setup.actionLabel}
                </UiText>
              </Button>
            </View>
          </View>
        ) : (
          <View className="gap-[10px]">
            {home.state.weekPlan.kind === 'flexible' ? (
              <FlexibleRoutineView
                onStartWorkout={home.startWorkout}
                plan={home.state.weekPlan}
                onOpenWorkout={home.openWorkout}
                onOpenRecord={home.openCompletedRecord}
                onManageRoutine={home.manageRoutines}
                isWorkoutRunning={home.isWorkoutRunning}
                onResume={home.resumeWorkout}
                recordsError={home.recordsError}
                onRetryRecords={home.retryRecords}
              />
            ) : (
              <WeeklyView plan={home.state.weekPlan} onSelectDate={home.selectDate} />
            )}
            {home.state.weekPlan.kind === 'cycle' && home.state.selectedSession && (
              <TodayView
                routineName={home.state.weekPlan.routineName}
                session={home.state.selectedSession}
                isWorkoutRunning={home.isWorkoutRunning}
                onResume={home.resumeWorkout}
                onStartWorkout={home.startWorkout}
                onOpenWorkout={home.openWorkout}
                onBrowseWorkouts={home.browseWorkouts}
                onManageRoutines={home.manageRoutines}
              />
            )}
          </View>
        )}

        <TrainingWidgets />
      </View>
    </ScrollView>
  )
}
