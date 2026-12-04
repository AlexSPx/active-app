import { Button, UiText } from '../../../components/ui/Controls'
import type { WorkoutRecordExercise } from '../../../types/api'
import type { WorkoutSessionActions } from '../hooks/useWorkoutSession'
import { View } from 'react-native'
import { FlashList } from '@shopify/flash-list'
import { useCallback, memo } from 'react'
import type { Exercise, Set } from '../../../types/workout-session'
import { WorkoutSessionSetRow } from './WorkoutSessionSetRow'
import { CardioSessionSetRow } from './CardioSessionSetRow'

import { hasSetValues } from '../utils'

interface WorkoutSessionExerciseProps {
  exercise: Exercise
  nextSetId: string | undefined
  index: number
  previousExercise?: WorkoutRecordExercise
  onUpdateSet: WorkoutSessionActions['updateSet']
  onToggleSetComplete: (exerciseId: string, setId: string) => void
  onAddSet: (exerciseId: string) => void
  onRemoveSet: (exerciseId: string, setIndex: number) => void
  onStartRestTimer: (setId: string) => void
}

export const WorkoutSessionExercise = memo(
  function WorkoutSessionExercise({
    exercise,
    index,
    nextSetId,
    previousExercise,
    onUpdateSet,
    onToggleSetComplete,
    onAddSet,
    onRemoveSet,
    onStartRestTimer,
  }: WorkoutSessionExerciseProps) {
    const isCardio =
      exercise.category === 'CARDIO' || exercise.coachPrescription?.sets[0]?.kind === 'timed'
    const renderSetRow = useCallback(
      ({ item: set, index }: { item: Set; index: number }) => {
        if (isCardio) {
          return (
            <CardioSessionSetRow
              set={set}
              index={index}
              isNext={set.id === nextSetId}
              canDelete={exercise.sets.length > 1}
              onUpdateDuration={(secs) =>
                onUpdateSet(exercise.sessionId, set.id, { durationSeconds: secs })
              }
              onToggleComplete={() => onToggleSetComplete(exercise.sessionId, set.id)}
              onDelete={() => onRemoveSet(exercise.sessionId, index)}
            />
          )
        }
        const weight = previousExercise?.weight[index]
        const reps = previousExercise?.reps[index]
        const previous =
          weight != null && reps != null && hasSetValues(exercise.category, { weight, reps })
            ? { weight, reps }
            : undefined
        return (
          <WorkoutSessionSetRow
            set={set}
            index={index}
            isNext={set.id === nextSetId}
            canDelete={exercise.sets.length > 1}
            previous={previous}
            onCopyPrevious={(values) => onUpdateSet(exercise.sessionId, set.id, values)}
            onUpdateSet={(field, value) =>
              onUpdateSet(exercise.sessionId, set.id, { [field]: value })
            }
            onToggleComplete={() => {
              onToggleSetComplete(exercise.sessionId, set.id)
              if (!set.completed && hasSetValues(exercise.category, set)) {
                onStartRestTimer(set.id)
              }
            }}
            onDelete={() => onRemoveSet(exercise.sessionId, index)}
          />
        )
      },
      [
        isCardio,
        nextSetId,
        previousExercise,
        exercise.category,
        exercise.sessionId,
        exercise.sets.length,
        onUpdateSet,
        onToggleSetComplete,
        onStartRestTimer,
        onRemoveSet,
      ]
    )

    return (
      <View className="w-full gap-field">
        <View className="gap-compact">
          <UiText accessibilityRole="header" textRole="compactScreenTitle">
            {exercise.name}
          </UiText>
          <UiText textRole="caption">
            {previousExercise && !isCardio
              ? 'Tap a previous result to copy it.'
              : exercise.primaryMuscles[0] || (isCardio ? 'Cardio' : 'Strength')}
          </UiText>
        </View>
        {exercise.coachPrescription?.guidance?.effort && (
          <UiText textRole="caption">
            Effort: {exercise.coachPrescription.guidance.effort.value}{' '}
            {exercise.coachPrescription.guidance.effort.kind === 'rpe' ? 'RPE' : 'reps in reserve'}
          </UiText>
        )}
        {exercise.coachPrescription?.guidance?.restSeconds !== undefined && (
          <UiText textRole="caption">
            Rest: {exercise.coachPrescription.guidance.restSeconds} seconds
          </UiText>
        )}
        {exercise.coachPrescription?.guidance?.progression && (
          <UiText textRole="caption">
            Progression: {exercise.coachPrescription.guidance.progression}
          </UiText>
        )}
        {exercise.coachPrescription?.sets.some(
          (set) => set.kind === 'strength' && set.load.kind === 'bodyweight'
        ) && (
          <UiText textRole="caption">Bodyweight targets are shown as 0 kg external load.</UiText>
        )}
        <View className="gap-compact">
          <View className="mb-compact w-full min-w-0 flex-row items-center gap-compact">
            <UiText textRole="caption" className="w-7 text-center">
              {isCardio ? '#' : 'Set'}
            </UiText>
            {!isCardio && (
              <UiText textRole="caption" className="w-[72px] text-center">
                Previous
              </UiText>
            )}
            <UiText textRole="caption" className="flex-1 text-center">
              {isCardio ? 'Duration (min:sec)' : 'kg'}
            </UiText>
            {!isCardio && (
              <UiText textRole="caption" className="flex-1 text-center">
                Reps
              </UiText>
            )}
            <UiText textRole="caption" className="w-action text-center">
              Done
            </UiText>
          </View>

          {/* Sets */}
          <View>
            <FlashList
              data={exercise.sets}
              renderItem={renderSetRow}
              keyExtractor={(item) => item.id}
              showsVerticalScrollIndicator={false}
              scrollEnabled={false}
            />
          </View>

          {/* Add Set Button */}
          <Button
            variant="ghost"
            className="self-start"
            accessibilityLabel={`Add ${isCardio ? 'interval' : 'set'} to ${exercise.name}`}
            onPress={() => onAddSet(exercise.sessionId)}
          >
            <UiText textRole="captionEmphasis">+ Add {isCardio ? 'interval' : 'set'}</UiText>
          </Button>
        </View>
      </View>
    )
  },
  (prevProps, nextProps) => {
    // Only re-render if exercise data has changed
    return (
      prevProps.index === nextProps.index &&
      prevProps.nextSetId === nextProps.nextSetId &&
      prevProps.previousExercise === nextProps.previousExercise &&
      prevProps.exercise.sessionId === nextProps.exercise.sessionId &&
      prevProps.exercise.sets.length === nextProps.exercise.sets.length &&
      prevProps.exercise.sets.every((set, index) => {
        const nextSet = nextProps.exercise.sets[index]
        return (
          set.id === nextSet.id &&
          set.weight === nextSet.weight &&
          set.reps === nextSet.reps &&
          set.durationSeconds === nextSet.durationSeconds &&
          set.completed === nextSet.completed
        )
      })
    )
  }
)
