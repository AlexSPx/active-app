import { CirclePlay } from '../../../components/ui/icons'
import { AddStrengthSetButton } from '../../../components/ui/AddStrengthSetButton'
import { Button, UiText } from '../../../components/ui/Controls'
import { exerciseCatalog } from '../../../lib/data/exercises'
import type { WorkoutRecordExercise } from '../../../types/api'
import type { WorkoutSessionActions } from '../hooks/useWorkoutSession'
import { previousWorkingIndex } from '../previous'
import { View, useWindowDimensions } from 'react-native'
import { useMemo, memo } from 'react'
import type { Exercise } from '../../../types/workout-session'
import { WorkoutSessionSetRow } from './WorkoutSessionSetRow'
import { CardioSessionSetRow } from './CardioSessionSetRow'

import { useSettingsStore } from '../../settings/stores/settingsStore'
import { hasSetValues } from '../utils'

const equipmentById = new Map(exerciseCatalog.map((item) => [item.id, item.equipment]))
const equipmentByName = new Map(exerciseCatalog.map((item) => [item.name, item.equipment]))

interface WorkoutSessionExerciseProps {
  exercise: Exercise
  nextSetId: string | undefined
  index: number
  previousExercise?: WorkoutRecordExercise
  onDemo?: (exercise: Exercise) => void
  onUpdateSet: WorkoutSessionActions['updateSet']
  onToggleSetComplete: (exerciseId: string, setId: string) => void
  onAddSet: WorkoutSessionActions['addSet']
  onRemoveSet: (exerciseId: string, setIndex: number) => void
  onStartRestTimer: (setId: string) => void
  onPlateKeyboardAction?: (open: (() => void) | null) => void
}

export const WorkoutSessionExercise = memo(function WorkoutSessionExercise({
  exercise,
  index,
  nextSetId,
  previousExercise,
  onDemo,
  onUpdateSet,
  onToggleSetComplete,
  onAddSet,
  onRemoveSet,
  onStartRestTimer,
  onPlateKeyboardAction,
}: WorkoutSessionExerciseProps) {
  const { width, fontScale } = useWindowDimensions()
  const stackFields = width < 316 || fontScale > 1.15
  const unit = useSettingsStore((state) => state.bodyWeightUnit)
  const showRir = useSettingsStore((state) => state.showRir)
  const isCardio =
    exercise.category === 'CARDIO' || exercise.coachPrescription?.sets[0]?.kind === 'timed'
  const equipment =
    exercise.equipment && exercise.equipment !== 'OTHER'
      ? exercise.equipment
      : (equipmentById.get(exercise.id) ?? equipmentByName.get(exercise.name))
  const barbellExerciseId = equipment === 'BARBELL' ? exercise.id : undefined
  const workingSetNumbers = useMemo(() => {
    let workingSetCount = 0
    return exercise.sets.map((set) => (set.setType === 'warmup' ? null : ++workingSetCount))
  }, [exercise.sets])

  return (
    <View className="w-full gap-compact border-b border-divider pb-[10px]">
      <View className="flex-row items-center gap-compact">
        <View className="min-w-0 flex-1 gap-[2px]">
          <UiText
            accessibilityRole="header"
            textRole="cardTitle"
            style={{ fontSize: width < 366 ? 17 : 19, letterSpacing: -0.55 }}
          >
            {exercise.name}
          </UiText>
          <UiText textRole="caption">
            {[
              exercise.primaryMuscles[0] || (isCardio ? 'Cardio' : 'Strength'),
              equipment
                ? equipment.charAt(0).toUpperCase() +
                  equipment.slice(1).toLowerCase().replace(/_/g, ' ')
                : null,
              exercise.sets.some((set) => set.amrap) ? 'A = AMRAP' : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </UiText>
        </View>
        {onDemo && equipmentById.has(exercise.id) && (
          <Button
            variant="ghost"
            density="compact"
            className="w-touch rounded-full bg-surface"
            accessibilityLabel={`Watch demonstration of ${exercise.name}`}
            onPress={() => onDemo(exercise)}
          >
            <CirclePlay size={18} aria-hidden />
          </Button>
        )}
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
        <UiText textRole="caption">Bodyweight targets are shown as 0 {unit} external load.</UiText>
      )}
      <View className="gap-compact pt-[5px]">
        <View
          className={
            isCardio
              ? 'w-full min-w-0 flex-row items-center gap-compact'
              : `w-full min-w-0 flex-row items-center gap-compact ${stackFields ? 'flex-wrap' : ''}`
          }
        >
          <UiText textRole="caption" className="w-touch text-center">
            {isCardio ? '#' : 'Set'}
          </UiText>
          <UiText
            textRole="caption"
            className={isCardio ? 'w-[72px] text-center' : 'w-[58px] text-center'}
          >
            Last
          </UiText>
          {!isCardio && stackFields && <View className="w-full" />}
          <UiText
            textRole="caption"
            className={!isCardio && !stackFields ? 'flex-[1.2] text-center' : 'flex-1 text-center'}
          >
            {isCardio ? 'Duration (min:sec)' : unit}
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
          <UiText textRole="caption" className="w-touch text-center">
            Done
          </UiText>
        </View>

        {/* Sets */}
        <View>
          {exercise.sets.map((set, setIndex) => {
            if (isCardio) {
              return (
                <CardioSessionSetRow
                  key={set.id}
                  set={set}
                  index={setIndex}
                  isNext={set.id === nextSetId}
                  canDelete={exercise.sets.length > 1}
                  previous={previousExercise?.durationSeconds?.[setIndex]}
                  onUpdateDuration={(secs) =>
                    onUpdateSet(exercise.sessionId, set.id, { durationSeconds: secs })
                  }
                  onToggleComplete={() => onToggleSetComplete(exercise.sessionId, set.id)}
                  onDelete={() => onRemoveSet(exercise.sessionId, setIndex)}
                />
              )
            }
            const workingSetNumber = workingSetNumbers[setIndex]
            const previousIndex = previousWorkingIndex(previousExercise, workingSetNumber)
            const weight = previousExercise?.weight[previousIndex]
            const reps = previousExercise?.reps[previousIndex]
            const previous = weight != null && reps != null ? { weight, reps } : undefined
            return (
              <WorkoutSessionSetRow
                key={set.id}
                barbellExerciseId={barbellExerciseId}
                onPlateKeyboardAction={onPlateKeyboardAction}
                set={set}
                index={setIndex}
                isNext={set.id === nextSetId}
                canDelete={exercise.sets.length > 1}
                unit={unit}
                previousDrops={
                  previousExercise?.stagedSets?.find((drop) => drop.setIndex === previousIndex)
                    ?.efforts
                }
                previous={previous}
                workingSetNumber={workingSetNumber}
                showRir={showRir}
                stackFields={stackFields}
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
                onDelete={() => onRemoveSet(exercise.sessionId, setIndex)}
              />
            )
          })}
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
            compact
            exerciseName={exercise.name}
            onAddSet={(setType) => onAddSet(exercise.sessionId, setType)}
            onAddDropSet={() => onAddSet(exercise.sessionId, 'drop-set')}
          />
        )}
      </View>
    </View>
  )
})
