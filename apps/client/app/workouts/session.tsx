import { useCallback, useMemo, useState } from 'react'
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  View,
  type LayoutChangeEvent,
} from 'react-native'
import { Stack } from 'expo-router'
import { useHeaderHeight } from 'expo-router/react-navigation'
import { FlashList } from '@shopify/flash-list'
import { UiText } from '../../components/ui/Controls'

import {
  WorkoutSessionExercise,
  WorkoutSessionHeader,
  WorkoutActions,
  useWorkoutSession,
  RestTimerOverlay,
  useRunningWorkoutStore,
} from '../../features/workout-session'
import { getCurrentDate } from '../../utils/date'
import { useAppNavigation } from '../../navigation/useAppNavigation'
import type { Exercise } from '../../types/workout-session'
import { useWorkoutCompletion } from '../../features/workout-session/hooks/useWorkoutCompletion'
import { getRestTimerNextStepText } from '../../features/workout-session/utils'

import { useWorkoutRecords } from '../../features/workouts/hooks/useWorkoutRecords'
import type { WorkoutRecordExercise } from '../../types/api'

function SessionExerciseSeparator() {
  return <View style={{ height: 16 }} />
}

export default function WorkoutSessionScreen() {
  const { goBack } = useAppNavigation()
  const headerHeight = useHeaderHeight()
  const [footerHeight, setFooterHeight] = useState(0)
  const startTime = useRunningWorkoutStore((state) => state.runningWorkout?.startTime ?? null)
  const {
    // State
    exercises,
    workoutName,
    // Actions
    updateSet,
    toggleSetComplete,
    addSet,
    removeSet,
    startRestTimer,
    extendRestTimer,
    skipRestTimer,
    finishWorkout,
    cancelWorkout,
    // Timer state
    activeTimer,
    restTime,
    remainingRest,
  } = useWorkoutSession()

  const finishWorkoutWithFeedback = useWorkoutCompletion(finishWorkout)

  const nextExercise = exercises.find((exercise) => exercise.sets.some((set) => !set.completed))
  const nextExerciseId = nextExercise?.sessionId
  const nextSetId = nextExercise?.sets.find((set) => !set.completed)?.id

  const { workoutRecords } = useWorkoutRecords()
  const previousSets = useMemo(() => {
    const byId = new Map<string, WorkoutRecordExercise>()
    const byLegacyName = new Map<string, WorkoutRecordExercise>()
    for (const record of workoutRecords) {
      for (const exercise of record.exerciseRecords) {
        if (exercise.exerciseId) {
          if (!byId.has(exercise.exerciseId)) byId.set(exercise.exerciseId, exercise)
        } else {
          const name = exercise.exerciseName.trim().toLowerCase()
          if (!byLegacyName.has(name)) byLegacyName.set(name, exercise)
        }
      }
    }
    return { byId, byLegacyName }
  }, [workoutRecords])

  const renderExercise = useCallback(
    ({ item: exercise, index }: { item: Exercise; index: number }) => (
      <WorkoutSessionExercise
        exercise={exercise}
        index={index}
        nextSetId={exercise.sessionId === nextExerciseId ? nextSetId : undefined}
        previousExercise={
          previousSets.byId.get(exercise.id) ??
          previousSets.byLegacyName.get(exercise.name.trim().toLowerCase())
        }
        onUpdateSet={updateSet}
        onToggleSetComplete={toggleSetComplete}
        onAddSet={addSet}
        onRemoveSet={removeSet}
        onStartRestTimer={startRestTimer}
      />
    ),
    [
      addSet,
      nextExerciseId,
      nextSetId,
      previousSets,
      removeSet,
      startRestTimer,
      toggleSetComplete,
      updateSet,
    ]
  )

  const totalSets = exercises.reduce((total, exercise) => total + exercise.sets.length, 0)
  const completedSets = exercises.reduce(
    (total, exercise) => total + exercise.sets.filter((set) => set.completed).length,
    0
  )

  const sessionDate = useMemo(() => getCurrentDate(), [])
  const listHeader = useMemo(
    () => (
      <WorkoutSessionHeader workoutName={workoutName} startTime={startTime} date={sessionDate} />
    ),
    [sessionDate, startTime, workoutName]
  )
  const sessionList = useMemo(
    () => (
      <FlashList
        style={{ flex: 1 }}
        data={exercises}
        renderItem={renderExercise}
        keyExtractor={(item) => item.sessionId}
        ItemSeparatorComponent={SessionExerciseSeparator}
        ListHeaderComponent={listHeader}
        ListHeaderComponentStyle={{ marginBottom: 16 }}
        showsVerticalScrollIndicator={false}
        keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
        keyboardShouldPersistTaps="handled"
      />
    ),
    [listHeader, exercises, renderExercise]
  )
  const nextStepText = useMemo(
    () =>
      activeTimer
        ? getRestTimerNextStepText(exercises, activeTimer)
        : 'Continue whenever you are ready.',
    [activeTimer, exercises]
  )

  const leaveAction = useCallback(
    () => (
      <Pressable
        className="min-h-touch justify-center px-compact"
        accessibilityRole="button"
        accessibilityLabel="Leave workout session"
        onPress={goBack}
      >
        <UiText textRole="captionEmphasis">Leave</UiText>
      </Pressable>
    ),
    [goBack]
  )

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={headerHeight}
    >
      <View className="flex-1 bg-background px-page">
        <Stack.Screen
          options={{
            title: 'Workout',
            headerBackVisible: false,
            headerLeft: () => null,
            headerRight: leaveAction,
          }}
        />
        {sessionList}
        <View
          className="bg-transparent"
          onLayout={(event: LayoutChangeEvent) => setFooterHeight(event.nativeEvent.layout.height)}
        >
          <WorkoutActions
            completedSets={completedSets}
            totalSets={totalSets}
            onFinishWorkout={finishWorkoutWithFeedback}
            onCancelWorkout={cancelWorkout}
            onGoBack={goBack}
          />
        </View>
        <RestTimerOverlay
          active={!!activeTimer}
          remaining={remainingRest}
          total={restTime}
          nextStepText={nextStepText}
          onExtend={extendRestTimer}
          onSkip={skipRestTimer}
          bottomOffset={footerHeight}
        />
      </View>
    </KeyboardAvoidingView>
  )
}
