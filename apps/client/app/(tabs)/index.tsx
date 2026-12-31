import { TodayNavigation } from '../../navigation/TodayNavigation'
import { WorkoutCard } from '../../features/workouts/components/WorkoutCard'
import { WorkoutEmblem } from '../../features/workouts/components/WorkoutEmblem'
import { useTabContentInset } from '../../navigation/TabContentInset'
import { Platform, Pressable, ScrollView, View } from 'react-native'
import { Button, UiText } from '../../components/ui/Controls'
import { Activity, CalendarDays, ChevronRight, Plus } from '../../components/ui/icons'
import { useCadenceColors } from '../../components/ui/useCadenceColors'
import { ErrorDisplay } from '../../components/ui/ErrorDisplay'
import { HomePlanSkeleton } from '../../components/ui/Skeleton'
import { TodayView } from '../../components/TodayView'
import { FlexibleRoutineView } from '../../features/training/components/FlexibleRoutineView'
import { WeeklyView } from '../../components/WeeklyView'
import { TrainingWidgets } from '../../features/training/components/TrainingWidgets'
import { useTrainingHomeController } from '../../features/training/hooks/useTrainingHomeController'

export default function HomePage() {
  if (Platform.OS !== 'ios') return <HomeScreen />
  return (
    <TodayNavigation>
      <HomeScreen />
    </TodayNavigation>
  )
}

function HomeScreen() {
  const bottomInset = useTabContentInset()
  const home = useTrainingHomeController()
  const colors = useCadenceColors()
  const isEmptyHome =
    home.state.kind === 'setup' &&
    home.state.setup.kind === 'first-workout' &&
    !home.isWorkoutRunning

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentInsetAdjustmentBehavior="automatic"
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{ paddingBottom: bottomInset }}
    >
      <View
        className="mx-auto w-full max-w-3xl gap-[10px] px-page pb-section"
        style={Platform.OS === 'ios' ? { marginTop: -8 } : undefined}
      >
        <View className="flex-row items-center justify-between gap-compact">
          <UiText textRole="caption" className="min-w-0 shrink" numberOfLines={1}>
            {home.todayLabel}
          </UiText>
          {!!home.weeklyProgress && (
            <UiText
              textRole="captionEmphasis"
              className="shrink-0"
              style={{ color: colors.accent }}
            >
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
        ) : isEmptyHome && home.state.kind === 'setup' ? (
          <View>
            <View className="mb-5 overflow-hidden rounded-[17px] bg-featured px-4 py-[18px]">
              <WorkoutEmblem size={72} top={24} />
              <UiText
                textRole="sectionHeading"
                accessibilityRole="header"
                className="mr-[66px]"
                style={{ color: colors.onFeatured }}
              >
                {home.state.setup.title}
              </UiText>
              <UiText
                textRole="caption"
                className="mb-1 mr-[70px] mt-[6px]"
                style={{ color: colors.onFeatured }}
              >
                {home.state.setup.description}
              </UiText>
              <Button
                shape="pill"
                onPress={home.state.setup.onAction}
                className="mt-3 min-h-[44px] flex-row gap-[6px] self-start px-[15px]"
              >
                <Plus size={16} color={colors.onAccent} aria-hidden />
                <UiText textRole="buttonOnAccent">{home.state.setup.actionLabel}</UiText>
              </Button>
            </View>
            <View className="flex-row items-center gap-3 border-t border-divider py-[14px]">
              <View className="size-[34px] items-center justify-center rounded-[12px] bg-secondary-container">
                <CalendarDays size={18} color={colors.onSecondaryContainer} aria-hidden />
              </View>
              <View className="min-w-0 flex-1">
                <UiText textRole="bodyEmphasis">Routines</UiText>
                <UiText textRole="caption">
                  After you save a workout, you can plan your week.
                </UiText>
              </View>
            </View>
            <View className="flex-row items-center gap-3 border-t border-divider py-[14px]">
              <View className="size-[34px] items-center justify-center rounded-[12px] bg-secondary-container">
                <Activity size={18} color={colors.onSecondaryContainer} aria-hidden />
              </View>
              <View className="min-w-0 flex-1">
                <UiText textRole="bodyEmphasis">Progress</UiText>
                <UiText textRole="caption">Finish a session to see your results here.</UiText>
              </View>
            </View>
          </View>
        ) : home.state.kind === 'setup' ? (
          <View className="gap-3">
            {home.quickWorkout ? (
              <WorkoutCard
                workout={home.quickWorkout}
                sessionLabel={home.isWorkoutRunning ? 'In progress' : 'Ready to train'}
                onStartWorkout={home.startWorkout}
                isWorkoutRunning={home.isWorkoutRunning}
                onResume={home.resumeWorkout}
                onPress={() => home.quickWorkout && home.openWorkout(home.quickWorkout.id)}
              />
            ) : home.isWorkoutRunning ? (
              <Button onPress={home.resumeWorkout}>Resume workout</Button>
            ) : null}
            <View className="gap-2 rounded-[16px] bg-surface p-[14px]">
              <UiText textRole="rowTitle" accessibilityRole="header">
                {home.state.setup.title}
              </UiText>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={home.state.setup.actionLabel}
                onPress={home.state.setup.onAction}
                className="min-h-[40px] flex-row items-center gap-[6px] self-start rounded-full bg-raised px-[14px] active:opacity-80"
              >
                {home.state.setup.kind === 'choose-routine' ? (
                  <ChevronRight size={16} color={colors.accent} aria-hidden />
                ) : (
                  <Plus size={16} color={colors.accent} aria-hidden />
                )}
                <UiText textRole="captionEmphasis">{home.state.setup.actionLabel}</UiText>
              </Pressable>
            </View>
          </View>
        ) : (
          <View className="gap-[10px]">
            {home.state.weekPlan.kind === 'flexible' ? (
              <FlexibleRoutineView
                onStartWorkout={home.startWorkout}
                plan={home.state.weekPlan}
                runningWorkout={home.runningWorkout}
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

        {!isEmptyHome && <TrainingWidgets />}
      </View>
    </ScrollView>
  )
}
