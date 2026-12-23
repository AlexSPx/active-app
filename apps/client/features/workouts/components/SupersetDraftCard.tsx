import { useEffect, useState } from 'react'
import { Keyboard, Pressable, View } from 'react-native'
import { Button, UiText } from '../../../components/ui/Controls'
import { CadenceOverlay } from '../../../components/ui/CadenceOverlay'
import {
  ArrowDown,
  ArrowUp,
  Minus,
  MoreHorizontal,
  Plus,
  Repeat,
  Timer,
} from '../../../components/ui/icons'
import { useCadenceColors } from '../../../components/ui/useCadenceColors'
import { StrengthTargetInput } from '../../../components/ui/WorkoutSetFields'
import { canonicalLoad, displayLoad, unitName } from '../../../utils/load'
import { useSettingsStore } from '../../settings/stores/settingsStore'
import type { WorkoutExercise, WorkoutSet } from '../../../types/workout'
import { summarizeDraftSupersetTarget } from '../supersets'

interface SupersetDraftCardProps {
  letter: string
  label: string
  exercises: [WorkoutExercise, WorkoutExercise]
  canMoveUp: boolean
  canMoveDown: boolean
  onUpdateSets: (exerciseId: string, sets: WorkoutSet[]) => void
  onAdjustRounds: (delta: -1 | 1) => void
  onSwap: () => void
  onMove: (direction: -1 | 1) => void
  onUngroup: () => void
}

function isMissingTarget(set: WorkoutSet | undefined) {
  return !set || set.weight == null || (!set.amrap && !set.reps)
}

function hasMissingTargets(exercise: WorkoutExercise) {
  return exercise.sets.some((set) => isMissingTarget(set))
}

function findInitialRound(exercises: [WorkoutExercise, WorkoutExercise], rounds: number): number {
  for (let round = 0; round < rounds; round++) {
    if (isMissingTarget(exercises[0].sets[round]) || isMissingTarget(exercises[1].sets[round])) {
      return round
    }
  }
  return 0
}

export function SupersetDraftCard({
  letter,
  label,
  exercises,
  canMoveUp,
  canMoveDown,
  onUpdateSets,
  onAdjustRounds,
  onSwap,
  onMove,
  onUngroup,
}: SupersetDraftCardProps) {
  const unit = useSettingsStore((s) => s.bodyWeightUnit) ?? 'kg'
  const restTimerEnabled = useSettingsStore((s) => s.restTimerEnabled) ?? true
  const restTimerDefaultSeconds = useSettingsStore((s) => s.restTimerDefaultSeconds) ?? 90
  const colors = useCadenceColors()
  const [actionsOpen, setActionsOpen] = useState(false)

  const rounds = Math.max(1, exercises[0].sets.length, exercises[1].sets.length)
  const [selectedRound, setSelectedRound] = useState(() => findInitialRound(exercises, rounds))

  useEffect(() => {
    if (selectedRound >= rounds) {
      setSelectedRound(Math.max(0, rounds - 1))
    }
  }, [rounds, selectedRound])

  const unitLabel = unitName(unit)
  const restText =
    restTimerEnabled && restTimerDefaultSeconds > 0
      ? `${restTimerDefaultSeconds}s rest after each round`
      : 'Rest after each round'

  const updateExerciseSetField = (
    exercise: WorkoutExercise,
    roundIndex: number,
    field: 'weight' | 'reps',
    value: number | null
  ) => {
    onUpdateSets(
      exercise.id,
      exercise.sets.map((set, index) =>
        index === roundIndex
          ? { ...set, [field]: value, ...(field === 'weight' ? { coachBodyweight: false } : {}) }
          : set
      )
    )
  }

  return (
    <View
      testID={`superset-draft-card-${letter}`}
      className="my-compact w-full min-w-0 rounded-[20px] bg-surface px-[10px] pb-[10px]"
    >
      {/* Header */}
      <View className="min-h-[42px] flex-row items-center gap-[6px] px-1">
        <Repeat size={17} color={colors.accent} aria-hidden />
        <UiText textRole="captionEmphasis" className="flex-1" accessibilityRole="header">
          {label}
        </UiText>
        <UiText textRole="caption" tabular>
          Round {selectedRound + 1} of {rounds}
        </UiText>
        <Button
          variant="ghost"
          density="compact"
          className="h-touch w-touch p-0"
          accessibilityLabel={`Actions for ${label}`}
          accessibilityState={{ expanded: actionsOpen }}
          onPress={() => {
            Keyboard.dismiss()
            setActionsOpen(true)
          }}
        >
          <MoreHorizontal size={20} color={colors.muted} aria-hidden />
        </Button>
      </View>

      {/* Exercise names above the table with A1/A2 markers */}
      <View testID="superset-exercise-names" className="gap-compact px-1 pb-2">
        {exercises.map((exercise, itemIdx) => {
          const marker = `${letter}${itemIdx + 1}`
          const missing = hasMissingTargets(exercise)
          const targetSummary = summarizeDraftSupersetTarget(exercise.sets)
          return (
            <View
              key={`${exercise.id}-${itemIdx}`}
              className="min-h-[32px] flex-row items-center gap-2"
            >
              <View className="size-[26px] items-center justify-center rounded-full bg-raised">
                <UiText textRole="captionEmphasis" className="text-[11px]" tabular>
                  {marker}
                </UiText>
              </View>
              <UiText textRole="bodyEmphasis" className="min-w-0 flex-1">
                {exercise.name}
              </UiText>
              {(missing || targetSummary) && (
                <UiText textRole="caption" tabular>
                  {missing ? 'Targets needed' : targetSummary}
                </UiText>
              )}
            </View>
          )
        })}
      </View>

      {/* Selectable rounds */}
      <View
        testID="superset-round-tabs"
        className={`mb-[6px] flex-row gap-[4px] ${rounds > 6 ? 'flex-wrap' : ''}`}
      >
        {Array.from({ length: rounds }, (_, roundIndex) => {
          const selected = roundIndex === selectedRound
          const cornerClass =
            rounds === 1
              ? 'rounded-[16px]'
              : roundIndex === 0
                ? 'rounded-l-[16px] rounded-r-[6px]'
                : roundIndex === rounds - 1
                  ? 'rounded-l-[6px] rounded-r-[16px]'
                  : 'rounded-[6px]'
          const surfaceClass = selected ? 'bg-accent' : 'bg-background'
          const textRole = selected ? 'captionOnAccent' : 'caption'

          return (
            <Pressable
              key={`round-${roundIndex}`}
              className={`min-h-[42px] flex-1 flex-row items-center justify-center gap-1 px-1 ${cornerClass} ${surfaceClass} active:opacity-80`}
              accessibilityRole="button"
              accessibilityLabel={`Round ${roundIndex + 1}`}
              accessibilityState={{ selected }}
              onPress={() => setSelectedRound(roundIndex)}
            >
              <UiText textRole={textRole} tabular>
                {rounds > 3 ? `${roundIndex + 1}` : `Round ${roundIndex + 1}`}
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
        <UiText textRole="meta" className="min-w-0 flex-1 text-center">
          {unit}
        </UiText>
        <UiText textRole="meta" className="min-w-0 flex-1 text-center">
          Reps
        </UiText>
      </View>

      {/* A1 and A2 rows for the selected round */}
      <View className="gap-[4px]">
        {exercises.map((exercise, itemIdx) => {
          const set = exercise.sets[selectedRound]
          if (!set) return null
          const marker = `${letter}${itemIdx + 1}`
          return (
            <View
              key={`${exercise.id}-${itemIdx}-${selectedRound}`}
              testID={`superset-row-${marker}`}
              className="min-h-[54px] w-full min-w-0 flex-row items-center gap-[3px] rounded-[12px] bg-background px-[3px]"
            >
              <View className="w-[36px] items-center justify-center">
                <View className="size-[30px] items-center justify-center rounded-full bg-raised">
                  <UiText textRole="captionEmphasis" className="text-[12px]" tabular>
                    {marker}
                  </UiText>
                </View>
              </View>

              <StrengthTargetInput
                key={`${exercise.id}-${selectedRound}-weight`}
                mode="editor"
                field="weight"
                index={selectedRound}
                weightUnit={unit}
                accessibilityLabel={`${exercise.name} round ${selectedRound + 1} weight in ${unitLabel}`}
                value={set.weight == null ? null : displayLoad(set.weight, unit)}
                onChange={(value) =>
                  updateExerciseSetField(
                    exercise,
                    selectedRound,
                    'weight',
                    canonicalLoad(value, unit)
                  )
                }
              />

              {set.amrap ? (
                <View className="min-w-0 flex-1 items-center justify-center">
                  <View className="h-[38px] w-full items-center justify-center rounded-[7px] bg-surface">
                    <UiText textRole="caption" style={{ fontSize: 11 }}>
                      AMRAP
                    </UiText>
                  </View>
                </View>
              ) : (
                <StrengthTargetInput
                  key={`${exercise.id}-${selectedRound}-reps`}
                  mode="editor"
                  field="reps"
                  index={selectedRound}
                  accessibilityLabel={`${exercise.name} round ${selectedRound + 1} reps`}
                  value={set.reps}
                  onChange={(value) =>
                    updateExerciseSetField(exercise, selectedRound, 'reps', value)
                  }
                />
              )}
            </View>
          )
        })}
      </View>

      {/* Rest hint & round adjustments */}
      <View className="flex-row items-center justify-center gap-[6px] pt-[9px]">
        <Timer size={14} color={colors.muted} aria-hidden />
        <UiText textRole="caption">{restText}</UiText>
      </View>

      <View className="mt-1 flex-row items-center justify-between gap-compact border-t border-divider pt-1">
        <Button
          variant="ghost"
          density="compact"
          className="flex-row gap-compact px-2"
          disabled={rounds <= 1}
          accessibilityLabel={`Remove round from ${label}`}
          onPress={() => onAdjustRounds(-1)}
        >
          <Minus size={14} color={colors.muted} aria-hidden />
          <UiText textRole="caption">Remove round</UiText>
        </Button>
        <Button
          variant="ghost"
          density="compact"
          className="flex-row gap-compact px-2"
          accessibilityLabel={`Add round to ${label}`}
          onPress={() => onAdjustRounds(1)}
        >
          <Plus size={14} color={colors.accent} aria-hidden />
          <UiText textRole="captionEmphasis">Add round</UiText>
        </Button>
      </View>

      {actionsOpen && (
        <CadenceOverlay open onOpenChange={setActionsOpen} title={`${label} actions`}>
          <View className="gap-field">
            <Button
              variant="ghost"
              className="flex-row justify-start gap-field"
              accessibilityLabel={`Swap ${letter}1 and ${letter}2`}
              onPress={() => {
                onSwap()
                setActionsOpen(false)
              }}
            >
              <Repeat size={20} color={colors.foreground} aria-hidden />
              <UiText>
                Swap {letter}1 and {letter}2
              </UiText>
            </Button>
            <Button
              variant="ghost"
              className="flex-row justify-start gap-field"
              disabled={!canMoveUp}
              accessibilityLabel={`Move ${label} earlier`}
              onPress={() => {
                onMove(-1)
                setActionsOpen(false)
              }}
            >
              <ArrowUp size={20} color={colors.foreground} aria-hidden />
              <UiText>Move earlier</UiText>
            </Button>
            <Button
              variant="ghost"
              className="flex-row justify-start gap-field"
              disabled={!canMoveDown}
              accessibilityLabel={`Move ${label} later`}
              onPress={() => {
                onMove(1)
                setActionsOpen(false)
              }}
            >
              <ArrowDown size={20} color={colors.foreground} aria-hidden />
              <UiText>Move later</UiText>
            </Button>
            <Button
              variant="ghost"
              className="flex-row justify-start gap-field"
              accessibilityLabel={`Ungroup ${label}`}
              onPress={() => {
                onUngroup()
                setActionsOpen(false)
              }}
            >
              <Minus size={20} color={colors.accent} aria-hidden />
              <UiText textRole="bodyDestructive">Ungroup superset</UiText>
            </Button>
            <Button variant="secondary" onPress={() => setActionsOpen(false)}>
              Cancel
            </Button>
          </View>
        </CadenceOverlay>
      )}
    </View>
  )
}
