import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  View,
  useWindowDimensions,
} from 'react-native'
import { router, Stack } from 'expo-router'
import { useHeaderHeight } from 'expo-router/react-navigation'
import { FlashList } from '@shopify/flash-list'
import { Button, UiText } from '../../components/ui/Controls'
import { ChevronLeft, Weight } from '../../components/ui/icons'
import { useCadenceColors } from '../../components/ui/useCadenceColors'

import {
  WorkoutSessionExercise,
  WorkoutSessionSuperset,
  WorkoutSessionHeader,
  WorkoutActions,
  useWorkoutSession,
  RestTimerOverlay,
  useRunningWorkoutStore,
} from '../../features/workout-session'
import { useAppNavigation } from '../../navigation/useAppNavigation'
import type { Exercise } from '../../types/workout-session'
import { useWorkoutCompletion } from '../../features/workout-session/hooks/useWorkoutCompletion'
import { hasSetValues, getRestTimerNextStepText } from '../../features/workout-session/utils'

import { useSettingsStore } from '../../features/settings/stores/settingsStore'
import { useWorkoutRecords } from '../../features/workouts/hooks/useWorkoutRecords'
import { previousByExercise } from '../../features/workout-session/previous'
import { groupSupersetItems, type WorkoutDisplayBlock } from '../../features/workouts/supersets'

export default function WorkoutSessionScreen() {
  const { goBack } = useAppNavigation()
  const headerHeight = useHeaderHeight()
  const { width } = useWindowDimensions()
  const { accent } = useCadenceColors()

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
    addSupersetRound,
    removeSupersetRound,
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

  // FlashList recycles rows, including repeated occurrences of the same exercise.
  const [expandedIds, setExpandedIds] = useState(
    () => new Set(nextExerciseId ? [nextExerciseId] : [])
  )
  useEffect(() => {
    if (nextExerciseId)
      setExpandedIds((ids) => (ids.has(nextExerciseId) ? ids : new Set(ids).add(nextExerciseId)))
  }, [nextExerciseId])
  const toggleExercise = useCallback((id: string) => {
    Keyboard.dismiss()
    setPlateKeyboardAction(null)
    setExpandedIds((ids) => {
      const next = new Set(ids)
      if (!next.delete(id)) next.add(id)
      return next
    })
  }, [])

  const sets = exercises.flatMap((exercise) => exercise.sets)
  const completed = sets.filter((set) => set.completed).length
  const exercisesRef = useRef(exercises)
  exercisesRef.current = exercises
  const activeTimerRef = useRef(activeTimer)
  activeTimerRef.current = activeTimer

  const toggle = useCallback(
    (exerciseId: string, setId: string) => {
      const runningExercises = useRunningWorkoutStore.getState().runningWorkout?.exercises
      const runningExercise = runningExercises?.find((item) => item.sessionId === exerciseId)
      const fallbackExercise = runningExercise
        ? undefined
        : exercisesRef.current.find((item) => item.sessionId === exerciseId)
      const category = runningExercise?.category ?? fallbackExercise?.category
      const coachPrescription =
        runningExercise?.coachPrescription ?? fallbackExercise?.coachPrescription
      const set = runningExercise
        ? runningExercise.sessionSets.find((item) => item.id === setId)
        : fallbackExercise?.sets.find((item) => item.id === setId)
      if (!set || (!runningExercise && !fallbackExercise)) return
      if (set.completed && activeTimerRef.current === setId) skipRestTimer()
      toggleSetComplete(exerciseId, setId)
      if (
        !set.completed &&
        hasSetValues(category ?? null, set, coachPrescription?.sets[0]?.kind === 'timed')
      ) {
        Keyboard.dismiss()
      }
    },
    [skipRestTimer, toggleSetComplete]
  )

  const { workoutRecords } = useWorkoutRecords()
  const previousSets = useMemo(
    () => previousByExercise(workoutRecords, startTime),
    [workoutRecords, startTime]
  )
  const exerciseIdsKey = exercises.map((exercise) => exercise.id).join('\0')
  const occurrence = useMemo(() => {
    const counts = new Map<string, number>()
    return exerciseIdsKey
      ? exerciseIdsKey.split('\0').map((id) => {
          const index = counts.get(id) ?? 0
          counts.set(id, index + 1)
          return index
        })
      : []
  }, [exerciseIdsKey])

  const displayBlocks = useMemo(() => groupSupersetItems(exercises), [exercises])

  const renderBlock = useCallback(
    ({ item: block }: { item: WorkoutDisplayBlock<Exercise>; index: number }) => {
      if (block.kind === 'superset') {
        return (
          <WorkoutSessionSuperset
            letter={block.letter}
            label={block.label}
            groupId={block.groupId}
            exercises={block.items}
            previousExercises={[
              previousSets.get(block.items[0].id)?.get(occurrence[block.indices[0]]),
              previousSets.get(block.items[1].id)?.get(occurrence[block.indices[1]]),
            ]}
            activeTimer={activeTimer}
            onUpdateSet={updateSet}
            onToggleSetComplete={toggle}
            onStartRestTimer={startRestTimer}
            onSkipRestTimer={skipRestTimer}
            onAddRound={addSupersetRound}
            onRemoveRound={removeSupersetRound}
            onPlateKeyboardAction={onPlateKeyboardAction}
          />
        )
      }
      const { item: exercise, index } = block
      return (
        <WorkoutSessionExercise
          exercise={exercise}
          expanded={expandedIds.has(exercise.sessionId)}
          onToggle={toggleExercise}
          nextSetId={exercise.sessionId === nextExerciseId ? nextSetId : undefined}
          previousExercise={previousSets.get(exercise.id)?.get(occurrence[index])}
          onUpdateSet={updateSet}
          onToggleSetComplete={toggle}
          onAddSet={addSet}
          onRemoveSet={removeSet}
          onStartRestTimer={startRestTimer}
          onPlateKeyboardAction={onPlateKeyboardAction}
        />
      )
    },
    [
      activeTimer,
      addSet,
      expandedIds,
      toggleExercise,
      addSupersetRound,
      nextExerciseId,
      nextSetId,
      onPlateKeyboardAction,
      previousSets,
      occurrence,
      removeSet,
      removeSupersetRound,
      skipRestTimer,
      startRestTimer,
      toggle,
      updateSet,
    ]
  )

  const headerRight = useCallback(
    () => (
      <View className="flex-row items-center gap-2">
        <RirToggle />
        <WorkoutSessionHeader startTime={startTime} />
      </View>
    ),
    [startTime]
  )
  const sessionList = (
    <FlashList
      style={{ flex: 1 }}
      data={displayBlocks}
      renderItem={renderBlock}
      getItemType={(block) => block.kind}
      keyExtractor={(block) => (block.kind === 'superset' ? block.groupId : block.item.sessionId)}
      extraData={expandedIds}
      showsVerticalScrollIndicator={false}
      keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
      keyboardShouldPersistTaps="handled"
    />
  )
  const nextStepText =
    activeTimer && displayBlocks.some((block) => block.kind === 'superset')
      ? getRestTimerNextStepText(exercises, activeTimer)
      : `Next · ${nextExercise?.name ?? 'Workout complete'}`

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
      <View className="flex-1 bg-background" style={{ paddingHorizontal: width < 336 ? 2 : 8 }}>
        <Stack.Screen
          options={{
            title: workoutName || 'Workout',
            headerTitleAlign: 'left',
            headerBackVisible: false,
            headerLeft: backAction,
            headerRight,
          }}
        />
        {sessionList}
        <RestTimerOverlay
          active={!!activeTimer}
          deadlineMs={restDeadlineMs}
          total={restTime}
          nextStepText={nextStepText}
          onExtend={extendRestTimer}
          onSkip={skipRestTimer}
          onFinish={finishRestTimer}
        />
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
        <View className="border-t border-divider px-2 pb-compact pt-2">
          <WorkoutActions
            completed={completed}
            total={sets.length}
            onAddExercise={() =>
              router.push({ pathname: '/exercises/search', params: { ctx: 'session' } })
            }
            onFinishWorkout={finishWorkoutWithFeedback}
            onCancelWorkout={cancelWorkout}
            onGoBack={goBack}
          />
        </View>
      </View>
    </KeyboardAvoidingView>
  )
}

function RirToggle() {
  const showRir = useSettingsStore((state) => state.showRir)
  const setShowRir = useSettingsStore((state) => state.setShowRir)
  return (
    <Button
      variant={showRir ? 'selected' : 'ghost'}
      density="compact"
      accessibilityRole="switch"
      accessibilityLabel="Show reps in reserve"
      accessibilityState={{ checked: showRir }}
      onPress={() => setShowRir(!showRir)}
    >
      <UiText textRole={showRir ? 'captionOnSecondary' : 'captionEmphasis'}>RIR</UiText>
    </Button>
  )
}
