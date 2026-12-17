import { canonicalLoad, displayLoad, unitName } from '../../../utils/load'
import { useSettingsStore } from '../../settings/stores/settingsStore'
import { useRef, useState } from 'react'
import { Keyboard, Pressable, View } from 'react-native'
import { AddStrengthSetButton } from '../../../components/ui/AddStrengthSetButton'
import { Button, UiText } from '../../../components/ui/Controls'
import { CadenceOverlay } from '../../../components/ui/CadenceOverlay'
import {
  ArrowDown,
  ArrowUp,
  Dumbbell,
  MoreHorizontal,
  Timer,
  Trash2,
} from '../../../components/ui/icons'
import { useCadenceColors } from '../../../components/ui/useCadenceColors'
import { SwipeToDeleteRow } from '../../../components/ui/SwipeToDeleteRow'
import { DurationTargetInput, StrengthTargetInput } from '../../../components/ui/WorkoutSetFields'
import type { WorkoutDraftSetType, WorkoutExercise, WorkoutSet } from '../../../types/workout'

interface ExerciseEditorProps {
  exercise: WorkoutExercise
  compact?: boolean
  onUpdateSets: (exerciseId: string, sets: WorkoutSet[]) => void
  onAddSet: (exerciseId: string, setType?: WorkoutDraftSetType) => void
  onRemoveSet: (exerciseId: string, setIndex: number) => void
  onMove?: (direction: -1 | 1) => void
  canMoveUp?: boolean
  canMoveDown?: boolean
  onRemove?: () => void
}

export default function ExerciseEditor({
  exercise,
  compact = false,
  onUpdateSets,
  onAddSet,
  onRemoveSet,
  onMove,
  canMoveUp = false,
  canMoveDown = false,
  onRemove,
}: ExerciseEditorProps) {
  const unit = useSettingsStore((s) => s.bodyWeightUnit)
  const [expanded, setExpanded] = useState(!compact)
  const [actionsOpen, setActionsOpen] = useState(false)
  const [dropKeysBySet, setDropKeysBySet] = useState<Record<number, string[]>>({})
  const nextDropKey = useRef(0)
  const cardio =
    exercise.category === 'CARDIO' || exercise.coachPrescription?.sets[0]?.kind === 'timed'
  const colors = useCadenceColors()
  const Badge = cardio ? Timer : Dumbbell
  let workingSetNumber = 0

  const updateSet = <Field extends 'reps' | 'weight' | 'durationSeconds'>(
    setIndex: number,
    field: Field,
    value: WorkoutSet[Field]
  ) => {
    onUpdateSets(
      exercise.id,
      exercise.sets.map((set, currentIndex) =>
        currentIndex === setIndex
          ? { ...set, [field]: value, ...(field === 'weight' ? { coachBodyweight: false } : {}) }
          : set
      )
    )
  }

  return (
    <View className={compact ? undefined : 'gap-field border-b border-divider pb-field'}>
      <View
        className={
          compact
            ? 'min-h-[52px] flex-row items-center gap-compact pl-[9px]'
            : 'flex-row items-start gap-compact'
        }
      >
        <Pressable
          className={
            compact
              ? 'min-h-[52px] min-w-0 flex-1 flex-row items-center gap-[9px] rounded-control px-compact focus:bg-raised active:bg-raised'
              : 'min-h-touch flex-1 justify-center'
          }
          onPress={() => setExpanded((value) => !value)}
          accessibilityRole="button"
          accessibilityState={{ expanded }}
          accessibilityLabel={`${exercise.name}, ${expanded ? 'hide' : 'edit'} sets`}
        >
          {compact ? (
            <>
              <View
                className="size-[38px] shrink-0 items-center justify-center rounded-[13px] bg-raised"
                aria-hidden
              >
                <Badge size={17} color={colors.accent} aria-hidden />
              </View>
              <View className="min-w-0 flex-1">
                <UiText textRole="bodyEmphasis">{exercise.name}</UiText>
                <UiText textRole="caption">
                  {exercise.sets.length}{' '}
                  {cardio
                    ? exercise.sets.length === 1
                      ? 'interval'
                      : 'intervals'
                    : exercise.sets.length === 1
                      ? 'set'
                      : 'sets'}
                  {exercise.sets.some((set) =>
                    cardio ? !set.durationSeconds : set.weight == null || (!set.amrap && !set.reps)
                  )
                    ? ' · Targets needed'
                    : ''}
                </UiText>
              </View>
            </>
          ) : (
            <>
              <UiText textRole="compactScreenTitle">{exercise.name}</UiText>
              <UiText textRole="caption">
                {exercise.primaryMuscles[0] || (cardio ? 'Cardio' : 'Other')} ·{' '}
                {exercise.sets.length} {cardio ? 'intervals' : 'sets'} ·{' '}
                {expanded ? 'Hide sets' : 'Edit sets'}
              </UiText>
            </>
          )}
        </Pressable>
        <Button
          variant="ghost"
          density="compact"
          className="h-touch w-touch p-0"
          accessibilityLabel={`Actions for ${exercise.name}`}
          accessibilityState={{ expanded: actionsOpen }}
          onPress={() => {
            Keyboard.dismiss()
            setActionsOpen(true)
          }}
        >
          <MoreHorizontal size={20} color={colors.muted} aria-hidden />
        </Button>
      </View>

      {expanded && (
        <View
          className={
            compact ? 'gap-compact border-t border-divider px-field py-field' : 'gap-compact'
          }
        >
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
          <View className="flex-row items-center gap-compact">
            <UiText textRole="meta" className={cardio ? 'w-7 text-center' : 'w-[72px] text-center'}>
              {cardio ? '#' : 'Set'}
            </UiText>
            <UiText textRole="meta" className="flex-1 text-center">
              {cardio ? 'Duration (min:sec)' : unit}
            </UiText>
            {!cardio && (
              <UiText textRole="meta" className="flex-1 text-center">
                Reps
              </UiText>
            )}
            <View className="w-action" />
          </View>

          {exercise.sets.map((set, setIndex) => {
            const warmup = !cardio && set.setType === 'warmup'
            const label = cardio ? setIndex + 1 : warmup ? 'Warm-up' : ++workingSetNumber
            const canDelete = exercise.sets.length > 1
            const deleteSet = () => {
              if (!canDelete) return
              setDropKeysBySet((current) => {
                const next: Record<number, string[]> = {}
                for (const [k, v] of Object.entries(current)) {
                  const idx = Number(k)
                  if (idx < setIndex) next[idx] = v
                  else if (idx > setIndex) next[idx - 1] = v
                }
                return next
              })
              onRemoveSet(exercise.id, setIndex)
            }

            const drops = cardio ? undefined : set.dropEfforts
            const updateDrops = (dropEfforts: WorkoutSet['dropEfforts']) =>
              onUpdateSets(
                exercise.id,
                exercise.sets.map((current, index) =>
                  index === setIndex ? { ...current, dropEfforts } : current
                )
              )
            return (
              <View
                key={`${exercise.id}-${setIndex}`}
                className={drops ? 'mb-field gap-compact' : undefined}
              >
                {drops && (
                  <UiText
                    textRole="captionEmphasis"
                    className="w-full rounded-control bg-surface px-field py-compact"
                  >
                    Drop set · Set {label}
                  </UiText>
                )}
                <SwipeToDeleteRow canDelete={canDelete} onDelete={deleteSet}>
                  <View className="flex-row items-center gap-compact rounded-control bg-background">
                    {warmup && (
                      <View
                        pointerEvents="none"
                        className="absolute inset-0 rounded-control bg-accent/10"
                      />
                    )}
                    <UiText
                      textRole="meta"
                      className={cardio ? 'w-7 text-center' : 'w-[72px] text-center'}
                    >
                      {drops ? 'Start' : label}
                      {!cardio && set.amrap && '\nAMRAP'}
                    </UiText>
                    {set.coachBodyweight && <UiText textRole="caption">Bodyweight</UiText>}
                    {cardio ? (
                      <DurationTargetInput
                        mode="editor"
                        index={setIndex}
                        seconds={set.durationSeconds}
                        onChange={(value) => updateSet(setIndex, 'durationSeconds', value)}
                      />
                    ) : (
                      <>
                        <StrengthTargetInput
                          mode="editor"
                          field="weight"
                          index={setIndex}
                          weightUnit={unit}
                          accessibilityLabel={`Set ${label} weight in ${unitName(unit)}`}
                          value={set.weight == null ? null : displayLoad(set.weight, unit)}
                          onChange={(value) =>
                            updateSet(setIndex, 'weight', canonicalLoad(value, unit))
                          }
                        />
                        {set.amrap ? (
                          <View className="flex-1" />
                        ) : (
                          <StrengthTargetInput
                            mode="editor"
                            field="reps"
                            index={setIndex}
                            value={set.reps}
                            onChange={(value) => updateSet(setIndex, 'reps', value)}
                          />
                        )}
                      </>
                    )}
                    <Button
                      variant="ghost"
                      density="compact"
                      className="h-action w-action"
                      disabled={!canDelete}
                      accessibilityLabel={`Delete ${cardio ? 'interval' : 'set'} ${setIndex + 1} for ${exercise.name}`}
                      accessibilityHint={
                        canDelete ? undefined : 'An exercise must keep at least one set.'
                      }
                      onPress={deleteSet}
                    >
                      <Trash2 size={16} color={colors.muted} aria-hidden />
                    </Button>
                  </View>
                </SwipeToDeleteRow>
                {drops?.map((drop, index) => {
                  const dropName = `Drop ${index + 1}`
                  const updateDrop = (field: 'weight' | 'reps', value: number | null) =>
                    updateDrops(
                      drops.map((effort, position) =>
                        position === index ? { ...effort, [field]: value } : effort
                      )
                    )
                  const dropKey = dropKeysBySet[setIndex]?.[index] ?? `init-${index}`
                  const removeDrop = () => {
                    setDropKeysBySet((current) => {
                      if (drops.length === 1) {
                        const { [setIndex]: _, ...rest } = current
                        return rest
                      }
                      return {
                        ...current,
                        [setIndex]: drops
                          .map((_, i) => current[setIndex]?.[i] ?? `init-${i}`)
                          .filter((_, position) => position !== index),
                      }
                    })
                    updateDrops(
                      drops.length === 1
                        ? undefined
                        : drops.filter((_, position) => position !== index)
                    )
                  }
                  return (
                    <SwipeToDeleteRow key={dropKey} onDelete={removeDrop}>
                      <View className="min-h-action flex-row items-center gap-compact rounded-control bg-background">
                        <UiText textRole="meta" className="w-[72px] text-center">
                          {dropName}
                        </UiText>
                        <StrengthTargetInput
                          mode="editor"
                          field="weight"
                          index={setIndex}
                          accessibilityLabel={`Set ${label}, ${dropName} weight in ${unitName(unit)}`}
                          weightUnit={unit}
                          value={drop.weight == null ? null : displayLoad(drop.weight, unit)}
                          onChange={(value) => updateDrop('weight', canonicalLoad(value, unit))}
                        />
                        <StrengthTargetInput
                          mode="editor"
                          field="reps"
                          index={setIndex}
                          accessibilityLabel={`Set ${label}, ${dropName} reps`}
                          value={drop.reps}
                          onChange={(value) => updateDrop('reps', value)}
                        />
                        <Button
                          variant="ghost"
                          density="compact"
                          className="h-action w-action"
                          accessibilityLabel={`Delete ${dropName.toLowerCase()} from set ${label}`}
                          onPress={removeDrop}
                        >
                          <Trash2 size={16} color={colors.muted} aria-hidden />
                        </Button>
                      </View>
                    </SwipeToDeleteRow>
                  )
                })}
                {drops && (
                  <Button
                    variant="ghost"
                    density="compact"
                    className="self-start"
                    accessibilityLabel={`Add drop to set ${label}`}
                    onPress={() => {
                      const nextKey = `drop-${++nextDropKey.current}`
                      setDropKeysBySet((current) => ({
                        ...current,
                        [setIndex]: [
                          ...drops.map((_, i) => current[setIndex]?.[i] ?? `init-${i}`),
                          nextKey,
                        ],
                      }))
                      updateDrops([...drops, { weight: null, reps: null }])
                    }}
                  >
                    <UiText textRole="captionEmphasis">+ Add drop</UiText>
                  </Button>
                )}
              </View>
            )
          })}

          {cardio ? (
            <Button
              variant="ghost"
              className="self-start"
              onPress={() => onAddSet(exercise.id)}
              accessibilityLabel={`Add interval to ${exercise.name}`}
            >
              <UiText textRole="bodyEmphasis">+ Add interval</UiText>
            </Button>
          ) : (
            <AddStrengthSetButton
              exerciseName={exercise.name}
              onAddSet={(setType) => onAddSet(exercise.id, setType)}
              onAddDropSet={() => onAddSet(exercise.id, 'drop-set')}
              onAddAmrapSet={
                exercise.coachPrescription ? undefined : () => onAddSet(exercise.id, 'amrap')
              }
            />
          )}
        </View>
      )}

      <CadenceOverlay
        open={actionsOpen}
        onOpenChange={setActionsOpen}
        title={`${exercise.name} actions`}
      >
        <View className="gap-field">
          {onMove && (
            <>
              <Button
                variant="ghost"
                className="flex-row justify-start gap-field"
                disabled={!canMoveUp}
                accessibilityLabel={`Move ${exercise.name} earlier`}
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
                accessibilityLabel={`Move ${exercise.name} later`}
                onPress={() => {
                  onMove(1)
                  setActionsOpen(false)
                }}
              >
                <ArrowDown size={20} color={colors.foreground} aria-hidden />
                <UiText>Move later</UiText>
              </Button>
            </>
          )}
          {onRemove && (
            <Button
              variant="ghost"
              className="flex-row justify-start gap-field"
              accessibilityLabel={`Remove ${exercise.name} from workout`}
              onPress={() => {
                onRemove()
                setActionsOpen(false)
              }}
            >
              <Trash2 size={20} color={colors.accent} aria-hidden />
              <UiText textRole="bodyDestructive">Remove exercise</UiText>
            </Button>
          )}
          <Button variant="secondary" onPress={() => setActionsOpen(false)}>
            Cancel
          </Button>
        </View>
      </CadenceOverlay>
    </View>
  )
}
