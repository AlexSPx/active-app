import { ChevronDown, CirclePlay } from '../../../components/ui/icons'
import { AddStrengthSetButton } from '../../../components/ui/AddStrengthSetButton'
import { Button, UiText } from '../../../components/ui/Controls'
import { exerciseCatalog } from '../../../lib/data/exercises'
import type { WorkoutRecordExercise } from '../../../types/api'
import type { WorkoutSessionActions } from '../hooks/useWorkoutSession'
import { previousWorkingIndex } from '../previous'
import { Pressable, View, useWindowDimensions } from 'react-native'
import { useCallback, useMemo, useState, memo } from 'react'
import type { Exercise, Set } from '../../../types/workout-session'
import { WorkoutSessionSetRow } from './WorkoutSessionSetRow'
import { CardioSessionSetRow } from './CardioSessionSetRow'

import { useSettingsStore } from '../../settings/stores/settingsStore'
import { hasSetValues } from '../utils'
import { haptics } from '../../../utils/haptics'

const equipmentById = new Map(exerciseCatalog.map((item) => [item.id, item.equipment]))
const equipmentByName = new Map(exerciseCatalog.map((item) => [item.name, item.equipment]))

interface WorkoutSessionExerciseProps {
  exercise: Exercise
  nextSetId: string | undefined
  expanded: boolean
  onToggle: (id: string) => void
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
  expanded,
  onToggle,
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
  const { fontScale } = useWindowDimensions()
  const [gridWidth, setGridWidth] = useState(0)
  const unit = useSettingsStore((state) => state.bodyWeightUnit)
  const showRir = useSettingsStore((state) => state.showRir)
  const isCardio =
    exercise.category === 'CARDIO' || exercise.coachPrescription?.sets[0]?.kind === 'timed'
  const fieldCount = showRir ? 3 : 2
  // Set and Done use 44 each, Last uses 58, and every column gap is 4.
  const minimumStrengthWidth = 2 * 44 + 58 + fieldCount * 44 + (fieldCount + 2) * 4
  const minimumCardioWidth = 3 * 44 + 72 + 3 * 4
  const preferredGutter = 12
  const minimumGridWidth = isCardio ? minimumCardioWidth : minimumStrengthWidth
  const gutter = gridWidth >= minimumGridWidth + 2 * preferredGutter ? preferredGutter : 4
  const stackFields = gridWidth - 2 * gutter < minimumStrengthWidth || fontScale > 1.15
  const equipment =
    exercise.equipment && exercise.equipment !== 'OTHER'
      ? exercise.equipment
      : (equipmentById.get(exercise.id) ?? equipmentByName.get(exercise.name))
  const barbellExerciseId = equipment === 'BARBELL' ? exercise.id : undefined
  const setTypesKey = exercise.sets.map((set) => (set.setType === 'warmup' ? 'w' : 's')).join('')
  const workingSetNumbers = useMemo(() => {
    let workingSetCount = 0
    return Array.from(setTypesKey, (kind) => (kind === 'w' ? null : ++workingSetCount))
  }, [setTypesKey])

  const previousBySetIndex = useMemo(() => {
    if (isCardio || !previousExercise) return []
    return workingSetNumbers.map((workingSetNumber) => {
      const previousIndex = previousWorkingIndex(previousExercise, workingSetNumber)
      const weight = previousExercise.weight[previousIndex]
      const reps = previousExercise.reps[previousIndex]
      const previous = weight != null && reps != null ? { weight, reps } : undefined
      const previousDrops = previousExercise.stagedSets?.find(
        (drop) => drop.setIndex === previousIndex
      )?.efforts
      return { previous, previousDrops }
    })
  }, [isCardio, previousExercise, workingSetNumbers])

  const handleToggleStrengthComplete = useCallback(
    (set: Set) => {
      onToggleSetComplete(exercise.sessionId, set.id)
      if (!set.completed && hasSetValues(exercise.category, set)) {
        onStartRestTimer(set.id)
      }
    },
    [exercise.category, exercise.sessionId, onStartRestTimer, onToggleSetComplete]
  )

  const handleToggleCardioComplete = useCallback(
    (setId: string) => onToggleSetComplete(exercise.sessionId, setId),
    [exercise.sessionId, onToggleSetComplete]
  )

  const handleUpdateCardioDuration = useCallback(
    (setId: string, durationSeconds: number) =>
      onUpdateSet(exercise.sessionId, setId, { durationSeconds }),
    [exercise.sessionId, onUpdateSet]
  )

  const handleRemoveSet = useCallback(
    (setIndex: number) => onRemoveSet(exercise.sessionId, setIndex),
    [exercise.sessionId, onRemoveSet]
  )

  const handleAddCardioInterval = useCallback(() => {
    haptics.light()
    onAddSet(exercise.sessionId)
  }, [exercise.sessionId, onAddSet])

  const handleAddStrengthSet = useCallback(
    (setType?: 'warmup') => {
      haptics.light()
      onAddSet(exercise.sessionId, setType)
    },
    [exercise.sessionId, onAddSet]
  )

  const handleAddDropSet = useCallback(() => {
    haptics.light()
    onAddSet(exercise.sessionId, 'drop-set')
  }, [exercise.sessionId, onAddSet])

  const summary = [
    exercise.primaryMuscles[0] || (isCardio ? 'Cardio' : 'Strength'),
    equipment
      ? equipment.charAt(0).toUpperCase() + equipment.slice(1).toLowerCase().replace(/_/g, ' ')
      : null,
  ]
    .filter(Boolean)
    .join(' · ')
  const demo = onDemo && equipmentById.has(exercise.id) && (
    <Button
      variant="ghost"
      density="compact"
      className="w-touch rounded-full bg-surface"
      accessibilityLabel={'Watch demonstration of ' + exercise.name}
      onPress={() => onDemo(exercise)}
    >
      <CirclePlay size={18} aria-hidden />
    </Button>
  )

  const count = exercise.sets.length
  const noun = isCardio ? 'interval' : 'set'
  const status = exercise.sets.every((set) => set.completed)
    ? 'Done'
    : `${count} ${noun}${count === 1 ? '' : 's'}`

  return (
    <View className="border-b border-divider">
      <View className="flex-row items-center">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${exercise.name}, ${summary}, ${status}`}
          accessibilityState={{ expanded }}
          onPress={() => {
            haptics.selection()
            onToggle(exercise.sessionId)
          }}
          className="min-h-[56px] min-w-0 flex-1 flex-row items-center gap-compact rounded-control py-compact active:bg-raised"
        >
          <View className="min-w-0 flex-1">
            <UiText textRole="bodyEmphasis">{exercise.name}</UiText>
            <UiText textRole="caption">{summary}</UiText>
          </View>
          {!expanded && (
            <UiText
              textRole="captionEmphasis"
              className="rounded-full bg-raised px-field py-compact"
            >
              {status}
            </UiText>
          )}
          <View style={{ transform: [{ rotate: expanded ? '180deg' : '0deg' }] }} aria-hidden>
            <ChevronDown size={18} />
          </View>
        </Pressable>
        {demo}
      </View>
      {expanded && (
        <View className="gap-compact rounded-card bg-surface py-compact mb-compact">
          {exercise.coachPrescription?.guidance?.effort && (
            <UiText textRole="caption">
              Effort: {exercise.coachPrescription.guidance.effort.value}{' '}
              {exercise.coachPrescription.guidance.effort.kind === 'rpe'
                ? 'RPE'
                : 'reps in reserve'}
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
            <UiText textRole="caption">
              Bodyweight targets are shown as 0 {unit} external load.
            </UiText>
          )}
          <View className="gap-compact pt-[5px]">
            <View
              testID="logger-set-grid"
              className="min-w-0 gap-compact"
              style={{ paddingHorizontal: gutter }}
              onLayout={(event) => setGridWidth(event.nativeEvent.layout.width)}
            >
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
                <UiText textRole="caption" className="min-w-0 flex-1 text-center">
                  {isCardio ? 'Duration (min:sec)' : unit}
                </UiText>
                {!isCardio && (
                  <UiText textRole="caption" className="min-w-0 flex-1 text-center">
                    Reps
                  </UiText>
                )}
                {!isCardio && showRir && (
                  <UiText textRole="caption" className="min-w-0 flex-1 text-center">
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
                        onUpdateDuration={handleUpdateCardioDuration}
                        onToggleComplete={handleToggleCardioComplete}
                        onRemoveSet={handleRemoveSet}
                      />
                    )
                  }
                  const workingSetNumber = workingSetNumbers[setIndex]
                  const prevEntry = previousBySetIndex[setIndex]
                  return (
                    <WorkoutSessionSetRow
                      key={set.id}
                      exerciseId={exercise.sessionId}
                      barbellExerciseId={barbellExerciseId}
                      onPlateKeyboardAction={onPlateKeyboardAction}
                      set={set}
                      index={setIndex}
                      isNext={set.id === nextSetId}
                      canDelete={exercise.sets.length > 1}
                      unit={unit}
                      previousDrops={prevEntry?.previousDrops}
                      previous={prevEntry?.previous}
                      workingSetNumber={workingSetNumber}
                      showRir={showRir}
                      stackFields={stackFields}
                      onUpdateSet={onUpdateSet}
                      onToggleComplete={handleToggleStrengthComplete}
                      onRemoveSet={handleRemoveSet}
                    />
                  )
                })}
              </View>
            </View>

            {isCardio ? (
              <Button
                variant="ghost"
                className="self-start"
                accessibilityLabel={`Add interval to ${exercise.name}`}
                onPress={handleAddCardioInterval}
              >
                <UiText textRole="captionEmphasis">+ Add interval</UiText>
              </Button>
            ) : (
              <View style={{ marginHorizontal: gutter }}>
                {exercise.sets.some((set) => set.amrap) && (
                  <UiText textRole="caption">A · AMRAP · As many reps as possible</UiText>
                )}
                {exercise.sets.some((set) => set.setType === 'warmup') && (
                  <UiText textRole="caption">W · Warm-up</UiText>
                )}
                <AddStrengthSetButton
                  compact
                  exerciseName={exercise.name}
                  onAddAmrapSet={() => {
                    haptics.light()
                    onAddSet(exercise.sessionId, 'amrap')
                  }}
                  onAddSet={handleAddStrengthSet}
                  onAddDropSet={handleAddDropSet}
                />
              </View>
            )}
          </View>
        </View>
      )}
    </View>
  )
})
