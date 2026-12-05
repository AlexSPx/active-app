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
import { ChevronLeft } from '../../components/ui/icons'
import { useCadenceColors } from '../../components/ui/useCadenceColors'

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
import {
  getRestTimerNextStepText,
  getSessionSetsInOrder,
} from '../../features/workout-session/utils'
import { workoutExerciseGroups } from '../../utils/workoutSupersets'
import { UiText } from '../../components/ui/Controls'

import { useWorkoutRecords } from '../../features/workouts/hooks/useWorkoutRecords'
import type { WorkoutRecordExercise } from '../../types/api'

function SessionExerciseSeparator() {
  return <View style={{ height: 16 }} />
}

export default function WorkoutSessionScreen() {
  const { goBack } = useAppNavigation()
  const headerHeight = useHeaderHeight()
  const { accent } = useCadenceColors()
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

  const groups = useMemo(() => workoutExerciseGroups(exercises), [exercises])
  const nextSet = useMemo(
    () => getSessionSetsInOrder(exercises).find(({ set }) => !set.completed),
    [exercises]
  )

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
    ({ item: group, index }: { item: [Exercise] | [Exercise, Exercise]; index: number }) => (
      <View className={group.length === 2 ? 'gap-field border-l-2 border-accent pl-field' : ''}>
        {group.length === 2 && (
          <View className="gap-compact">
            <UiText textRole="bodyEmphasis" accessibilityRole="header">
              Superset
            </UiText>
            <UiText textRole="caption">Alternate sets, then rest after each round.</UiText>
          </View>
        )}
        {group.map((exercise) => (
          <WorkoutSessionExercise
            key={exercise.sessionId}
            exercise={exercise}
            index={index}
            nextSetId={
              nextSet?.exercise.sessionId === exercise.sessionId ? nextSet.set.id : undefined
            }
            previousExercise={
              previousSets.byId.get(exercise.id) ??
              previousSets.byLegacyName.get(exercise.name.trim().toLowerCase())
            }
            onUpdateSet={updateSet}
            onToggleSetComplete={toggleSetComplete}
            onAddSet={addSet}
            onRemoveSet={removeSet}
          />
        ))}
      </View>
    ),
    [addSet, nextSet, previousSets, removeSet, toggleSetComplete, updateSet]
  )

  const sessionDate = useMemo(() => getCurrentDate(), [])
  const listHeader = useMemo(
    () => <WorkoutSessionHeader startTime={startTime} date={sessionDate} />,
    [sessionDate, startTime]
  )
  const sessionList = useMemo(
    () => (
      <FlashList
        style={{ flex: 1 }}
        data={groups}
        renderItem={renderExercise}
        keyExtractor={(item) => item[0].sessionId}
        ItemSeparatorComponent={SessionExerciseSeparator}
        ListHeaderComponent={listHeader}
        ListHeaderComponentStyle={{ marginBottom: 16 }}
        showsVerticalScrollIndicator={false}
        keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
        keyboardShouldPersistTaps="handled"
      />
    ),
    [listHeader, groups, renderExercise]
  )
  const nextStepText = useMemo(
    () =>
      activeTimer
        ? getRestTimerNextStepText(exercises, activeTimer)
        : 'Continue whenever you are ready.',
    [activeTimer, exercises]
  )

  const backAction = useCallback(
    () => (
      <Pressable
        className="h-action w-action items-center justify-center"
        accessibilityRole="button"
        accessibilityLabel="Go back"
        onPress={goBack}
      >
        <ChevronLeft size={24} color={accent} aria-hidden />
      </Pressable>
    ),
    [accent, goBack]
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
            title: workoutName || 'Workout',
            headerTitleAlign: 'left',
            headerBackVisible: false,
            headerLeft: backAction,
            headerRight: () => null,
          }}
        />
        {sessionList}
        <View
          className="bg-transparent"
          onLayout={(event: LayoutChangeEvent) => setFooterHeight(event.nativeEvent.layout.height)}
        >
          <WorkoutActions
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
