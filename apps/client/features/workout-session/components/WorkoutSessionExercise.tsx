import { AddStrengthSetButton } from '../../../components/ui/AddStrengthSetButton'
import { Button, UiText } from '../../../components/ui/Controls'
import { exerciseCatalog } from '../../../lib/data/exercises'
import type { WorkoutRecordExercise } from '../../../types/api'
import type { WorkoutSessionActions } from '../hooks/useWorkoutSession'
import { View } from 'react-native'
import { FlashList } from '@shopify/flash-list'
import { useCallback, memo } from 'react'
import type { Exercise, Set } from '../../../types/workout-session'
import { WorkoutSessionSetRow } from './WorkoutSessionSetRow'
import { CardioSessionSetRow } from './CardioSessionSetRow'

import { useSettingsStore } from '../../settings/stores/settingsStore'
import { hasSetValues } from '../utils'

interface WorkoutSessionExerciseProps {
  exercise: Exercise
  nextSetId: string | undefined
  index: number
  previousExercise?: WorkoutRecordExercise
  onUpdateSet: WorkoutSessionActions['updateSet']
  onToggleSetComplete: (exerciseId: string, setId: string) => void
  onAddSet: WorkoutSessionActions['addSet']
  onRemoveSet: (exerciseId: string, setIndex: number) => void
  onStartRestTimer: (setId: string) => void
  onPlateKeyboardAction?: (open: (() => void) | null) => void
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
    onPlateKeyboardAction,
  }: WorkoutSessionExerciseProps) {
    const showRir = useSettingsStore((state) => state.showRir)
    const isCardio =
      exercise.category === 'CARDIO' || exercise.coachPrescription?.sets[0]?.kind === 'timed'
    const equipment =
      exercise.equipment && exercise.equipment !== 'OTHER'
        ? exercise.equipment
        : (exerciseCatalog.find(({ id }) => id === exercise.id)?.equipment ??
          exerciseCatalog.find(({ name }) => name === exercise.name)?.equipment)
    const barbellExerciseId = equipment === 'BARBELL' ? exercise.id : undefined
    let workingSetCount = 0
    const workingSetNumbers = exercise.sets.map((set) =>
      set.setType === 'warmup' ? null : ++workingSetCount
    )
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
        const workingSetNumber = workingSetNumbers[index]
        const previousIndex = workingSetNumber === null ? -1 : workingSetNumber - 1
        const weight = previousExercise?.weight[previousIndex]
        const reps = previousExercise?.reps[previousIndex]
        const previous =
          weight != null && reps != null && hasSetValues(exercise.category, { weight, reps })
            ? { weight, reps }
            : undefined
        return (
          <WorkoutSessionSetRow
            barbellExerciseId={barbellExerciseId}
            onPlateKeyboardAction={onPlateKeyboardAction}
            set={set}
            index={index}
            isNext={set.id === nextSetId}
            canDelete={exercise.sets.length > 1}
            previous={previous}
            workingSetNumber={workingSetNumber}
            showRir={showRir}
            onChangeSetType={(setType) => onUpdateSet(exercise.sessionId, set.id, { setType })}
            onChangeStagedSet={(stagedSet) =>
              onUpdateSet(exercise.sessionId, set.id, { stagedSet })
            }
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
        barbellExerciseId,
        nextSetId,
        previousExercise,
        exercise.category,
        exercise.sessionId,
        exercise.sets.length,
        workingSetNumbers,
        showRir,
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
            <UiText
              textRole="caption"
              className={isCardio ? 'w-7 text-center' : 'w-[72px] text-center'}
            >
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
            {!isCardio && showRir && (
              <UiText textRole="caption" className="flex-1 text-center">
                RIR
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

          {isCardio ? (
            <Button
              variant="ghost"
              className="self-start"
              accessibilityLabel={`Add interval to ${exercise.name}`}
              onPress={() => onAddSet(exercise.sessionId)}
            >
              <UiText textRole="captionEmphasis">+ Add interval</UiText>
            </Button>
          ) : (
            <AddStrengthSetButton
              exerciseName={exercise.name}
              onAddSet={(setType) => onAddSet(exercise.sessionId, setType)}
              onAddDropSet={() => onAddSet(exercise.sessionId, 'drop-set')}
            />
          )}
        </View>
      </View>
    )
  },
  (prevProps, nextProps) => {
    // Only re-render if exercise data has changed
    return (
      prevProps.index === nextProps.index &&
      prevProps.nextSetId === nextProps.nextSetId &&
      prevProps.onPlateKeyboardAction === nextProps.onPlateKeyboardAction &&
      prevProps.previousExercise === nextProps.previousExercise &&
      prevProps.exercise.sessionId === nextProps.exercise.sessionId &&
      prevProps.exercise.id === nextProps.exercise.id &&
      prevProps.exercise.name === nextProps.exercise.name &&
      prevProps.exercise.equipment === nextProps.exercise.equipment &&
      prevProps.exercise.sets.length === nextProps.exercise.sets.length &&
      prevProps.exercise.sets.every((set, index) => {
        const nextSet = nextProps.exercise.sets[index]
        return (
          set.id === nextSet.id &&
          set.weight === nextSet.weight &&
          set.reps === nextSet.reps &&
          set.durationSeconds === nextSet.durationSeconds &&
          set.setType === nextSet.setType &&
          set.rir === nextSet.rir &&
          set.stagedSet === nextSet.stagedSet &&
          set.amrap === nextSet.amrap &&
          set.completed === nextSet.completed
        )
      })
    )
  }
)
