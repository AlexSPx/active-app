import { memo, useEffect, useMemo, useState } from 'react'
import { Keyboard, Pressable, View } from 'react-native'
import { useCSSVariable } from 'uniwind'
import { Button, UiText } from '../../../components/ui/Controls'
import { StrengthTargetInput } from '../../../components/ui/WorkoutSetFields'
import { Check, CirclePlay, Minus, Plus, Repeat, Timer } from '../../../components/ui/icons'
import { useCadenceColors } from '../../../components/ui/useCadenceColors'
import { exerciseCatalog } from '../../../lib/data/exercises'
import type { WorkoutRecordExercise } from '../../../types/api'
import type { Exercise, Set } from '../../../types/workout-session'
import { haptics } from '../../../utils/haptics'
import { canonicalLoad, displayLoad, unitName } from '../../../utils/load'
import { useSettingsStore } from '../../settings/stores/settingsStore'
import type { WorkoutSessionActions } from '../hooks/useWorkoutSession'
import { previousWorkingIndex } from '../previous'
import { hasSetValues, isCompleteDrop } from '../utils'
import { PlateCalculator } from './PlateCalculator'
import { SetCompletionButton } from './SetCompletionButton'

const equipmentById = new Map(exerciseCatalog.map((item) => [item.id, item.equipment]))
const equipmentByName = new Map(exerciseCatalog.map((item) => [item.name, item.equipment]))

export interface WorkoutSessionSupersetProps {
  letter: string
  label: string
  groupId: string
  exercises: [Exercise, Exercise]
  previousExercises: [WorkoutRecordExercise | undefined, WorkoutRecordExercise | undefined]
  activeTimer: string | null
  onDemo?: (exercise: Exercise) => void
  onUpdateSet: WorkoutSessionActions['updateSet']
  onToggleSetComplete: (exerciseId: string, setId: string) => void
  onStartRestTimer: (setId: string) => void
  onSkipRestTimer: () => void
  onAddRound?: (supersetGroup: string) => void
  onRemoveRound?: (supersetGroup: string) => void
  onPlateKeyboardAction?: (open: (() => void) | null) => void
}

function getWorkingSetNumbers(sets: Set[]): (number | null)[] {
  let working = 0
  return sets.map((set) => (set.setType === 'warmup' ? null : ++working))
}

function findInitialRound(exercises: [Exercise, Exercise], roundCount: number): number {
  for (let r = 0; r < roundCount; r++) {
    if (!(exercises[0].sets[r]?.completed && exercises[1].sets[r]?.completed)) {
      return r
    }
  }
  return Math.max(0, roundCount - 1)
}

export const WorkoutSessionSuperset = memo(function WorkoutSessionSuperset({
  letter,
  label,
  groupId,
  exercises,
  previousExercises,
  activeTimer,
  onDemo,
  onUpdateSet,
  onToggleSetComplete,
  onStartRestTimer,
  onSkipRestTimer,
  onAddRound,
  onRemoveRound,
  onPlateKeyboardAction,
}: WorkoutSessionSupersetProps) {
  const unit = useSettingsStore((s) => s.bodyWeightUnit) ?? 'kg'
  const showRir = useSettingsStore((s) => s.showRir) ?? false
  const restTimerEnabled = useSettingsStore((s) => s.restTimerEnabled) ?? true
  const restTimerDefaultSeconds = useSettingsStore((s) => s.restTimerDefaultSeconds) ?? 90
  const colors = useCadenceColors()
  const completeInkVar = useCSSVariable('--color-on-session-complete')
  const completeInk = typeof completeInkVar === 'string' ? completeInkVar : colors.trend

  const roundCount = Math.max(1, Math.min(exercises[0].sets.length, exercises[1].sets.length))
  const [selectedRound, setSelectedRound] = useState(() => findInitialRound(exercises, roundCount))
  const [calculator, setCalculator] = useState<{
    exercise: Exercise
    setId: string
    weight: number | null
  } | null>(null)

  useEffect(() => {
    if (selectedRound >= roundCount) {
      setSelectedRound(Math.max(0, roundCount - 1))
    }
  }, [roundCount, selectedRound])

  const workingSetNumbersByExercise = useMemo(
    () =>
      [getWorkingSetNumbers(exercises[0].sets), getWorkingSetNumbers(exercises[1].sets)] as const,
    [exercises]
  )

  const isRoundComplete = (roundIndex: number) =>
    Boolean(exercises[0].sets[roundIndex]?.completed && exercises[1].sets[roundIndex]?.completed)

  const allComplete = Array.from({ length: roundCount }, (_, r) => r).every(isRoundComplete)
  const unitLabel = unitName(unit)
  const restText =
    restTimerEnabled && restTimerDefaultSeconds > 0
      ? `${restTimerDefaultSeconds}s rest after each round`
      : 'Rest after each round'

  const handleToggleSet = (itemIndex: 0 | 1, set: Set) => {
    const exercise = exercises[itemIndex]
    const partner = exercises[itemIndex === 0 ? 1 : 0]
    const partnerSet = partner.sets[selectedRound]
    const wasCompleted = set.completed
    const valid = hasSetValues(
      exercise.category,
      set,
      exercise.coachPrescription?.sets[0]?.kind === 'timed'
    )

    onToggleSetComplete(exercise.sessionId, set.id)

    if (wasCompleted) {
      if (partnerSet && activeTimer === partnerSet.id) {
        onSkipRestTimer()
      }
      return
    }

    if (!valid) return

    if (partnerSet?.completed) {
      onStartRestTimer(set.id)
      const nextIncomplete = Array.from({ length: roundCount }, (_, r) => r).find(
        (r) => r !== selectedRound && !isRoundComplete(r)
      )
      if (nextIncomplete != null) {
        setSelectedRound(nextIncomplete)
      }
    }
  }

  return (
    <View
      testID={`logger-superset-card-${letter}`}
      className="w-full min-w-0 rounded-[20px] bg-surface px-[10px] pb-[10px]"
    >
      {/* Header */}
      <View className="min-h-[42px] flex-row items-center gap-[6px] px-1">
        <Repeat size={17} color={colors.accent} aria-hidden />
        <UiText textRole="captionEmphasis" className="flex-1" accessibilityRole="header">
          {label}
        </UiText>
        <UiText
          textRole={allComplete ? 'captionOnSessionComplete' : 'caption'}
          tabular
          accessibilityLiveRegion="polite"
        >
          {allComplete ? 'Complete' : `Round ${selectedRound + 1} of ${roundCount}`}
        </UiText>
      </View>

      {/* Exercise names above the table with A1/A2 markers */}
      <View testID="superset-exercise-names" className="gap-compact px-1 pb-2">
        {exercises.map((exercise, itemIdx) => {
          const marker = `${letter}${itemIdx + 1}`
          const hasDemo = onDemo && equipmentById.has(exercise.id)
          return (
            <View key={exercise.sessionId} className="min-h-[32px] flex-row items-center gap-2">
              <View className="size-[26px] items-center justify-center rounded-full bg-raised">
                <UiText textRole="captionEmphasis" className="text-[11px]" tabular>
                  {marker}
                </UiText>
              </View>
              <UiText textRole="bodyEmphasis" className="min-w-0 flex-1">
                {exercise.name}
              </UiText>
              {hasDemo && (
                <Button
                  variant="ghost"
                  density="compact"
                  className="h-[34px] w-[34px] min-h-[34px] rounded-full bg-background p-0"
                  accessibilityLabel={`Watch demonstration of ${exercise.name}`}
                  onPress={() => onDemo(exercise)}
                >
                  <CirclePlay size={16} aria-hidden />
                </Button>
              )}
            </View>
          )
        })}
      </View>

      {/* Selectable rounds */}
      <View
        testID="superset-round-tabs"
        className={`mb-[6px] flex-row gap-[4px] ${roundCount > 6 ? 'flex-wrap' : ''}`}
      >
        {Array.from({ length: roundCount }, (_, roundIndex) => {
          const done = isRoundComplete(roundIndex)
          const selected = roundIndex === selectedRound
          const cornerClass =
            roundCount === 1
              ? 'rounded-[16px]'
              : roundIndex === 0
                ? 'rounded-l-[16px] rounded-r-[6px]'
                : roundIndex === roundCount - 1
                  ? 'rounded-l-[6px] rounded-r-[16px]'
                  : 'rounded-[6px]'
          const surfaceClass = selected
            ? 'bg-accent'
            : done
              ? 'bg-session-complete'
              : 'bg-background'
          const textRole = selected
            ? 'captionOnAccent'
            : done
              ? 'captionOnSessionComplete'
              : 'caption'

          return (
            <Pressable
              key={`round-${roundIndex}`}
              className={`min-h-[42px] flex-1 flex-row items-center justify-center gap-1 px-1 ${cornerClass} ${surfaceClass} active:opacity-80`}
              accessibilityRole="button"
              accessibilityLabel={`Round ${roundIndex + 1}${done ? ', complete' : ''}`}
              accessibilityState={{ selected }}
              onPress={() => {
                haptics.selection()
                setSelectedRound(roundIndex)
              }}
            >
              {done && (
                <Check size={14} color={selected ? colors.onAccent : completeInk} aria-hidden />
              )}
              <UiText textRole={textRole} tabular>
                {roundCount > 3 ? `${roundIndex + 1}` : `Round ${roundIndex + 1}`}
              </UiText>
            </Pressable>
          )
        })}
      </View>

      {/* Table column labels */}
      <View
        testID="superset-table-header"
        className="flex-row items-center gap-[3px] px-[3px] pb-[4px]"
      >
        <UiText textRole="meta" className="w-[36px] text-center">
          Set
        </UiText>
        <UiText textRole="meta" className="min-w-[58px] flex-[1.15] text-center">
          Last
        </UiText>
        <UiText textRole="meta" className="min-w-0 flex-1 text-center">
          {unit}
        </UiText>
        <UiText textRole="meta" className="min-w-0 flex-1 text-center">
          Reps
        </UiText>
        {showRir && (
          <UiText textRole="meta" className="min-w-0 flex-1 text-center">
            RIR
          </UiText>
        )}
        <UiText textRole="meta" className="w-touch text-center">
          Done
        </UiText>
      </View>

      {/* A1 and A2 rows for the selected round */}
      <View className="gap-[4px]">
        {exercises.map((exercise, itemIdx) => {
          const rowIndex = itemIdx as 0 | 1
          const set = exercise.sets[selectedRound]
          if (!set) return null

          const marker = `${letter}${rowIndex + 1}`
          const firstSet = exercises[0].sets[selectedRound]
          const isCurrent = !set.completed && (rowIndex === 0 || Boolean(firstSet?.completed))

          const previousExercise = previousExercises[rowIndex]
          const workingSetNumber = workingSetNumbersByExercise[rowIndex][selectedRound]
          const prevIndex = previousWorkingIndex(previousExercise, workingSetNumber)
          const prevWeight = prevIndex >= 0 ? previousExercise?.weight[prevIndex] : undefined
          const prevReps = prevIndex >= 0 ? previousExercise?.reps[prevIndex] : undefined
          const hasPrevious =
            prevWeight != null &&
            prevReps != null &&
            isCompleteDrop({ weight: prevWeight, reps: prevReps })

          const equipment =
            exercise.equipment && exercise.equipment !== 'OTHER'
              ? exercise.equipment
              : (equipmentById.get(exercise.id) ?? equipmentByName.get(exercise.name))
          const isBarbell = equipment === 'BARBELL'
          const openCalculator = () => {
            Keyboard.dismiss()
            setCalculator({ exercise, setId: set.id, weight: set.weight })
          }

          const rowBg = set.completed
            ? 'bg-session-complete'
            : isCurrent
              ? 'bg-raised'
              : 'bg-background'
          const badgeClass = set.completed
            ? 'border border-session-complete-outline bg-session-complete'
            : isCurrent
              ? 'bg-accent'
              : 'bg-raised'
          const badgeTextRole = set.completed
            ? 'captionOnSessionComplete'
            : isCurrent
              ? 'captionOnAccent'
              : 'captionEmphasis'

          return (
            <View
              key={`${exercise.sessionId}-${set.id}`}
              testID={`superset-row-${marker}`}
              className={`min-h-[54px] w-full min-w-0 flex-row items-center gap-[3px] rounded-[12px] px-[3px] ${rowBg}`}
            >
              {isCurrent && (
                <View
                  pointerEvents="none"
                  className="absolute inset-0 rounded-[12px] border-l-2 border-accent"
                />
              )}

              {/* Set column: A1/A2 */}
              <View className="w-[36px] items-center justify-center">
                <View
                  className={`size-[30px] items-center justify-center rounded-full ${badgeClass}`}
                >
                  <UiText textRole={badgeTextRole} className="text-[12px]" tabular>
                    {marker}
                  </UiText>
                </View>
              </View>

              {/* Last column */}
              {hasPrevious && !set.completed ? (
                <Button
                  variant="ghost"
                  density="compact"
                  className="min-h-touch min-w-[58px] flex-[1.15] px-0"
                  accessibilityLabel={`Fill ${exercise.name} round ${selectedRound + 1} with ${displayLoad(prevWeight, unit)} ${unitLabel} for ${prevReps} reps`}
                  accessibilityHint="Fills only this exercise and round without completing it."
                  onPress={() => {
                    haptics.light()
                    onUpdateSet(exercise.sessionId, set.id, {
                      weight: prevWeight,
                      reps: prevReps,
                    })
                  }}
                >
                  <UiText textRole="captionEmphasis" className="text-center underline" tabular>
                    {displayLoad(prevWeight, unit)} × {prevReps}
                  </UiText>
                </Button>
              ) : (
                <View className="min-h-touch min-w-[58px] flex-[1.15] items-center justify-center">
                  <UiText
                    textRole={set.completed ? 'captionOnSessionComplete' : 'caption'}
                    className="text-center"
                    tabular
                  >
                    {hasPrevious ? `${displayLoad(prevWeight, unit)} × ${prevReps}` : '—'}
                  </UiText>
                </View>
              )}

              {/* Weight column */}
              <StrengthTargetInput
                key={`${exercise.sessionId}-${set.id}-weight`}
                mode="session"
                field="weight"
                index={selectedRound}
                weightUnit={unit}
                accessibilityLabel={`${exercise.name} round ${selectedRound + 1} weight in ${unitLabel}`}
                value={set.weight == null ? null : displayLoad(set.weight, unit)}
                completed={set.completed}
                isNext={isCurrent}
                onChange={(value) =>
                  onUpdateSet(exercise.sessionId, set.id, {
                    weight: canonicalLoad(value, unit),
                  })
                }
                onFocus={isBarbell ? () => onPlateKeyboardAction?.(openCalculator) : undefined}
                onBlur={isBarbell ? () => onPlateKeyboardAction?.(null) : undefined}
              />

              {/* Reps column */}
              <StrengthTargetInput
                key={`${exercise.sessionId}-${set.id}-reps`}
                mode="session"
                field="reps"
                index={selectedRound}
                accessibilityLabel={`${exercise.name} round ${selectedRound + 1} reps`}
                value={set.reps}
                completed={set.completed}
                isNext={isCurrent}
                onChange={(value) => onUpdateSet(exercise.sessionId, set.id, { reps: value })}
              />

              {/* Optional RIR column */}
              {showRir && (
                <StrengthTargetInput
                  key={`${exercise.sessionId}-${set.id}-rir`}
                  mode="session"
                  field="rir"
                  index={selectedRound}
                  accessibilityLabel={`${exercise.name} round ${selectedRound + 1} reps in reserve`}
                  value={set.rir}
                  completed={set.completed}
                  isNext={isCurrent}
                  onChange={(value) => onUpdateSet(exercise.sessionId, set.id, { rir: value })}
                />
              )}

              {/* Done column */}
              <SetCompletionButton
                completed={set.completed}
                isNext={isCurrent}
                label={`${set.completed ? 'Undo' : 'Complete'} ${exercise.name} round ${selectedRound + 1}`}
                onPress={() => handleToggleSet(rowIndex, set)}
              />
            </View>
          )
        })}
      </View>

      {/* Rest hint & live round adjustments */}
      <View className="flex-row items-center justify-center gap-[6px] pt-[9px]">
        <Timer size={14} color={colors.muted} aria-hidden />
        <UiText textRole="caption">{restText}</UiText>
      </View>

      {(onAddRound || onRemoveRound) && (
        <View className="mt-1 flex-row items-center justify-between gap-compact border-t border-divider pt-1">
          {onRemoveRound && (
            <Button
              variant="ghost"
              density="compact"
              className="flex-row gap-compact px-2"
              disabled={roundCount <= 1}
              accessibilityLabel={`Remove round from ${label}`}
              onPress={() => {
                haptics.light()
                onRemoveRound(groupId)
              }}
            >
              <Minus size={14} color={colors.muted} aria-hidden />
              <UiText textRole="caption">Remove round</UiText>
            </Button>
          )}
          {onAddRound && (
            <Button
              variant="ghost"
              density="compact"
              className="flex-row gap-compact px-2"
              accessibilityLabel={`Add round to ${label}`}
              onPress={() => {
                haptics.light()
                onAddRound(groupId)
              }}
            >
              <Plus size={14} color={colors.accent} aria-hidden />
              <UiText textRole="captionEmphasis">Add round</UiText>
            </Button>
          )}
        </View>
      )}

      {calculator && (
        <PlateCalculator
          key={`${calculator.exercise.sessionId}:${calculator.setId}`}
          exerciseId={calculator.exercise.id}
          weight={calculator.weight}
          previousWeight={null}
          onClose={() => setCalculator(null)}
          onApply={(weight) => {
            onUpdateSet(calculator.exercise.sessionId, calculator.setId, { weight })
            setCalculator(null)
          }}
        />
      )}
    </View>
  )
})
