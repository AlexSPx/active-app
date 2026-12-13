import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Keyboard,
  TextInput,
  type TextInputInstance,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  View,
  type LayoutChangeEvent,
} from 'react-native'
import { Stack } from 'expo-router'
import { useHeaderHeight } from 'expo-router/react-navigation'
import { FlashList, type FlashListRef } from '@shopify/flash-list'
import { Button, UiText } from '../../components/ui/Controls'
import { ChevronLeft, Weight } from '../../components/ui/icons'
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
import { getRestTimerNextStepText, hasSetValues } from '../../features/workout-session/utils'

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
  const [keyboardVisible, setKeyboardVisible] = useState(() => Keyboard.isVisible())
  const [plateKeyboardAction, setPlateKeyboardAction] = useState<(() => void) | null>(null)
  const onPlateKeyboardAction = useCallback((open: (() => void) | null) => {
    setPlateKeyboardAction(() => open)
  }, [])

  useEffect(() => {
    const show = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow',
      () => setKeyboardVisible(true)
    )
    const hide = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide',
      () => setKeyboardVisible(false)
    )
    return () => {
      show.remove()
      hide.remove()
    }
  }, [])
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
    finishRestTimer,
    finishWorkout,
    cancelWorkout,
    // Timer state
    activeTimer,
    restTime,
    restDeadlineMs,
  } = useWorkoutSession()

  const finishWorkoutWithFeedback = useWorkoutCompletion(finishWorkout)

  const nextExercise = exercises.find((exercise) => exercise.sets.some((set) => !set.completed))
  const nextExerciseId = nextExercise?.sessionId
  const nextSetId = nextExercise?.sets.find((set) => !set.completed)?.id

  const listRef = useRef<FlashListRef<Exercise>>(null)
  const nextInput = useRef<TextInputInstance>(null)
  const [lastCompletion, setLastCompletion] = useState<{
    exerciseId: string
    setId: string
  } | null>(null)
  const sets = exercises.flatMap((exercise) => exercise.sets)
  const completed = sets.filter((set) => set.completed).length
  const undoExercise = exercises.find(
    (exercise) => exercise.sessionId === lastCompletion?.exerciseId
  )
  const undoIndex =
    undoExercise?.sets.findIndex((set) => set.id === lastCompletion?.setId && set.completed) ?? -1
  const toggle = useCallback(
    (exerciseId: string, setId: string) => {
      const exercise = exercises.find((item) => item.sessionId === exerciseId)
      const set = exercise?.sets.find((item) => item.id === setId)
      if (!exercise || !set) return
      if (set.completed && activeTimer === setId) skipRestTimer()
      toggleSetComplete(exerciseId, setId)
      if (set.completed) setLastCompletion(null)
      else if (
        hasSetValues(exercise.category, set, exercise.coachPrescription?.sets[0]?.kind === 'timed')
      )
        setLastCompletion({ exerciseId, setId })
    },
    [activeTimer, exercises, skipRestTimer, toggleSetComplete]
  )

  const previousCount = useRef(completed)
  useEffect(() => {
    const advanced = completed > previousCount.current
    previousCount.current = completed
    if (!advanced || !lastCompletion || !nextExercise || TextInput.State.currentlyFocusedInput())
      return
    const index = exercises.indexOf(nextExercise)
    let cancelled = false
    async function advance() {
      if (!nextInput.current)
        await listRef.current?.scrollToIndex({
          index,
          animated: false,
        })
      if (!cancelled && !TextInput.State.currentlyFocusedInput()) nextInput.current?.focus()
    }
    void advance()
    return () => {
      cancelled = true
    }
  }, [completed, exercises, lastCompletion, nextExercise])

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
        nextInput={nextInput}
        nextSetId={exercise.sessionId === nextExerciseId ? nextSetId : undefined}
        previousExercise={
          previousSets.byId.get(exercise.id) ??
          previousSets.byLegacyName.get(exercise.name.trim().toLowerCase())
        }
        onUpdateSet={updateSet}
        onToggleSetComplete={toggle}
        onAddSet={addSet}
        onRemoveSet={removeSet}
        onStartRestTimer={startRestTimer}
        onPlateKeyboardAction={onPlateKeyboardAction}
      />
    ),
    [
      addSet,
      nextExerciseId,
      nextSetId,
      onPlateKeyboardAction,
      previousSets,
      removeSet,
      startRestTimer,
      toggle,
      updateSet,
    ]
  )

  const sessionDate = useMemo(() => getCurrentDate(), [])
  const listHeader = useMemo(
    () => <WorkoutSessionHeader startTime={startTime} date={sessionDate} />,
    [sessionDate, startTime]
  )
  const sessionList = useMemo(
    () => (
      <FlashList
        ref={listRef}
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
          <View className="flex-row flex-wrap items-center justify-between gap-compact">
            <UiText textRole="captionEmphasis" accessibilityLiveRegion="polite">
              {completed} of {sets.length} sets complete
            </UiText>
            {undoExercise && undoIndex >= 0 && lastCompletion && (
              <Button
                variant="ghost"
                density="compact"
                accessibilityLabel={`Undo completion of ${undoExercise.name}, set ${undoIndex + 1}`}
                onPress={() => toggle(lastCompletion.exerciseId, lastCompletion.setId)}
              >
                <UiText textRole="captionEmphasis">Undo</UiText>
              </Button>
            )}
            {keyboardVisible && plateKeyboardAction && (
              <View className="flex-row justify-end border-t border-divider py-compact">
                <Button
                  variant="secondary"
                  density="compact"
                  accessibilityLabel="Open plate calculator"
                  onPress={plateKeyboardAction}
                >
                  <View className="flex-row items-center gap-compact">
                    <Weight size={16} aria-hidden />
                    <UiText textRole="captionOnSecondary">Plates</UiText>
                  </View>
                </Button>
              </View>
            )}
          </View>
          <WorkoutActions
            onFinishWorkout={finishWorkoutWithFeedback}
            onCancelWorkout={cancelWorkout}
            onGoBack={goBack}
          />
        </View>
        <RestTimerOverlay
          active={!!activeTimer}
          deadlineMs={restDeadlineMs}
          total={restTime}
          nextStepText={nextStepText}
          onExtend={extendRestTimer}
          onSkip={skipRestTimer}
          onFinish={finishRestTimer}
          bottomOffset={footerHeight}
        />
      </View>
    </KeyboardAvoidingView>
  )
}
