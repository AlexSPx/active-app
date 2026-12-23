import { ChevronDown } from '../../../components/ui/icons'
import { AddStrengthSetButton } from '../../../components/ui/AddStrengthSetButton'
import { Button, UiText } from '../../../components/ui/Controls'
import { exerciseCatalog } from '../../../lib/data/exercises'
import type { WorkoutRecordExercise } from '../../../types/api'
import type { WorkoutSessionActions } from '../hooks/useWorkoutSession'
import { previousWorkingIndex } from '../previous'
import { Pressable, View, useWindowDimensions, type TextInputInstance } from 'react-native'
import { useCallback, useMemo, useState, memo, useRef, useEffect } from 'react'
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
  const gutter = 3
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

  const [beforeAdd, setBeforeAdd] = useState<Set[] | null>(null)
  const addedInput = useRef<TextInputInstance>(null)
  function addSet(kind?: 'warmup' | 'drop-set' | 'amrap') {
    haptics.light()
    setBeforeAdd(exercise.sets)
    onAddSet(exercise.sessionId, kind)
  }
  useEffect(() => {
    if (!beforeAdd || beforeAdd === exercise.sets) return
    const input = addedInput.current
    setBeforeAdd(null)
    input?.focus()
  }, [beforeAdd, exercise.sets])

  const equipmentName = equipment
    ? equipment.charAt(0).toUpperCase() + equipment.slice(1).toLowerCase().replace(/_/g, ' ')
    : null
  const summary = isCardio
    ? 'Cardio · min:sec'
    : [equipmentName ?? exercise.primaryMuscles[0] ?? 'Strength', showRir && 'RIR enabled']
        .filter(Boolean)
        .join(' · ')
  const count = exercise.sets.length
  const noun = isCardio ? 'interval' : 'set'
  const done = exercise.sets.every((set) => set.completed)
  const status = done ? 'Done' : `${count} ${noun}${count === 1 ? '' : 's'}`

  return (
    <View>
      <View className="flex-row items-center py-[4px]">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${exercise.name}, ${summary}, ${status}`}
          accessibilityState={{ expanded }}
          onPress={() => {
            haptics.selection()
            onToggle(exercise.sessionId)
          }}
          className="min-h-[52px] min-w-0 flex-1 flex-row items-center gap-2 rounded-control px-2 py-[6px] active:bg-raised"
        >
          <View className="min-w-0 flex-1">
            <UiText textRole="bodyEmphasis">{exercise.name}</UiText>
            <UiText textRole="caption">{summary}</UiText>
          </View>
          {!expanded && (
            <View
              className={`min-h-6 shrink-0 justify-center rounded-[9px] px-2 ${done ? 'bg-session-complete' : 'bg-raised'}`}
            >
              <UiText
                textRole={done ? 'captionOnSessionComplete' : 'captionEmphasis'}
                numberOfLines={1}
              >
                {status}
              </UiText>
            </View>
          )}
          <View style={{ transform: [{ rotate: expanded ? '180deg' : '0deg' }] }} aria-hidden>
            <ChevronDown size={18} />
          </View>
        </Pressable>
      </View>
      {expanded && (
        <View className="gap-compact px-2 pb-2">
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
          <View className="gap-compact">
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
                  {isCardio ? 'Time' : unit}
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
                  const inputRef =
                    beforeAdd && !beforeAdd.some((existing) => existing.id === set.id)
                      ? addedInput
                      : undefined
                  if (isCardio) {
                    return (
                      <CardioSessionSetRow
                        key={set.id}
                        inputRef={inputRef}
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
                      inputRef={inputRef}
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
                className="w-full"
                accessibilityLabel={`Add interval to ${exercise.name}`}
                onPress={() => addSet()}
              >
                <UiText textRole="captionEmphasis">+ Add interval</UiText>
              </Button>
            ) : (
              <View style={{ marginHorizontal: gutter }}>
                {exercise.sets.some((set) => set.amrap) && (
                  <UiText textRole="caption">AMRAP · As many reps as possible</UiText>
                )}
                {exercise.sets.some((set) => set.setType === 'warmup') && (
                  <UiText textRole="caption">W · Warm-up</UiText>
                )}
                <AddStrengthSetButton
                  compact
                  exerciseName={exercise.name}
                  onAddAmrapSet={() => addSet('amrap')}
                  onAddSet={addSet}
                  onAddDropSet={() => addSet('drop-set')}
                />
              </View>
            )}
          </View>
        </View>
      )}
      <View className="mx-2 border-b border-divider" />
    </View>
  )
})
