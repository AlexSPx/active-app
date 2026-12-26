import { summarizeDraftSupersetTarget } from '../../workouts/supersets'
import { formatSeconds } from '../../../utils/workoutUtils'
import { canonicalLoad, displayLoad, unitName } from '../../../utils/load'
import { useSettingsStore } from '../../settings/stores/settingsStore'
import { useRef, useState } from 'react'
import { Keyboard, Pressable, ScrollView, View } from 'react-native'
import { AddStrengthSetButton } from '../../../components/ui/AddStrengthSetButton'
import { Button, UiText } from '../../../components/ui/Controls'
import { CadenceOverlay } from '../../../components/ui/CadenceOverlay'
import { SetTypeOptions } from '../../../components/ui/SetTypeOptions'
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  MoreHorizontal,
  Repeat,
  Trash2,
  X,
} from '../../../components/ui/icons'
import { useCadenceColors } from '../../../components/ui/useCadenceColors'
import { SwipeToDeleteRow } from '../../../components/ui/SwipeToDeleteRow'
import { DurationTargetInput, StrengthTargetInput } from '../../../components/ui/WorkoutSetFields'
import { exerciseCatalog } from '../../../lib/data/exercises'
import type { WorkoutDraftSetType, WorkoutExercise, WorkoutSet } from '../../../types/workout'

const equipmentById = new Map(exerciseCatalog.map((item) => [item.id, item.equipment]))
const equipmentByName = new Map(exerciseCatalog.map((item) => [item.name, item.equipment]))

interface ExerciseEditorProps {
  exercise: WorkoutExercise
  initiallyExpanded?: boolean
  onUpdateSets: (exerciseId: string, sets: WorkoutSet[]) => void
  onAddSet: (exerciseId: string, setType?: WorkoutDraftSetType) => void
  onRemoveSet: (exerciseId: string, setIndex: number) => void
  onMove?: (direction: -1 | 1) => void
  canMoveUp?: boolean
  canMoveDown?: boolean
  onRemove?: () => void
  pairPartnerName?: string
  onPairAsSuperset?: () => void
}

function formatEquipment(raw: string | null | undefined): string | null {
  if (!raw || raw === 'OTHER') return null
  return raw.charAt(0).toUpperCase() + raw.slice(1).toLowerCase().replace(/_/g, ' ')
}

export default function ExerciseEditor({
  exercise,
  initiallyExpanded = true,
  onUpdateSets,
  onAddSet,
  onRemoveSet,
  onMove,
  canMoveUp = false,
  canMoveDown = false,
  onRemove,
  pairPartnerName,
  onPairAsSuperset,
}: ExerciseEditorProps) {
  const unit = useSettingsStore((s) => s.bodyWeightUnit)
  const [expanded, setExpanded] = useState(initiallyExpanded)
  const [actionsOpen, setActionsOpen] = useState(false)
  const [setOptionsIndex, setSetOptionsIndex] = useState<number | null>(null)
  const [dropKeysBySet, setDropKeysBySet] = useState<Record<number, string[]>>({})
  const nextDropKey = useRef(0)
  const cardio =
    exercise.category === 'CARDIO' || exercise.coachPrescription?.sets[0]?.kind === 'timed'
  const colors = useCadenceColors()
  const gutter = 3

  const count = exercise.sets.length
  const unitLabel = cardio ? (count === 1 ? 'interval' : 'intervals') : count === 1 ? 'set' : 'sets'
  const needsTargets = exercise.sets.some((set) =>
    cardio ? !set.durationSeconds : set.weight == null || (!set.amrap && !set.reps)
  )
  const equipmentName = formatEquipment(
    equipmentById.get(exercise.id) ?? equipmentByName.get(exercise.name)
  )
  const summary = cardio
    ? ['Cardio · min:sec', needsTargets && 'Targets needed'].filter(Boolean).join(' · ')
    : [equipmentName ?? exercise.primaryMuscles[0] ?? 'Strength', needsTargets && 'Targets needed']
        .filter(Boolean)
        .join(' · ')

  const compactTarget =
    !initiallyExpanded && !expanded && !needsTargets
      ? cardio
        ? formatSeconds(exercise.sets.reduce((sum, set) => sum + (set.durationSeconds ?? 0), 0)) +
          ' total'
        : summarizeDraftSupersetTarget(exercise.sets)
      : ''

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

  const deleteSetAt = (setIndex: number) => {
    if (exercise.sets.length <= 1) return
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

  const changeSetType = (setIndex: number, kind: 'working' | 'warmup' | 'drop-set' | 'amrap') => {
    onUpdateSets(
      exercise.id,
      exercise.sets.map((current, index) => {
        if (index !== setIndex) return current
        const next: WorkoutSet = {
          weight: current.weight,
          reps: kind === 'amrap' ? null : current.reps,
          ...(current.durationSeconds !== undefined
            ? { durationSeconds: current.durationSeconds }
            : {}),
          ...(current.coachBodyweight ? { coachBodyweight: true } : {}),
        }
        if (kind === 'warmup') next.setType = 'warmup'
        if (kind === 'amrap') next.amrap = true
        if (kind === 'drop-set') {
          next.dropEfforts = current.dropEfforts?.length
            ? current.dropEfforts
            : [{ weight: null, reps: null }]
        }
        return next
      })
    )
    setSetOptionsIndex(null)
  }

  const removeExercise = onRemove
    ? () => {
        Keyboard.dismiss()
        onRemove()
      }
    : undefined

  const header = (
    <View className="flex-row items-center bg-background py-[4px]">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={exercise.name + (expanded ? ', hide sets' : ', edit sets')}
        accessibilityState={{ expanded }}
        accessibilityHint={
          removeExercise ? 'Swipe this header left or use the Remove exercise action.' : undefined
        }
        accessibilityActions={
          removeExercise ? [{ name: 'delete', label: 'Remove exercise' }] : undefined
        }
        onAccessibilityAction={(event) => {
          if (event.nativeEvent.actionName === 'delete') removeExercise?.()
        }}
        onPress={() => setExpanded((value) => !value)}
        className="min-h-[52px] min-w-0 flex-1 flex-row items-center gap-2 rounded-control px-2 py-[6px] active:bg-raised"
      >
        <View className="min-w-0 flex-1">
          <UiText textRole="bodyEmphasis">{exercise.name}</UiText>
          <UiText textRole="caption">{compactTarget || summary}</UiText>
        </View>
        {!expanded && (
          <View className="min-h-6 shrink-0 justify-center rounded-[9px] bg-raised px-2">
            <UiText textRole="captionEmphasis" numberOfLines={1}>
              {count} {unitLabel}
            </UiText>
          </View>
        )}
        <View style={{ transform: [{ rotate: expanded ? '180deg' : '0deg' }] }} aria-hidden>
          <ChevronDown size={18} />
        </View>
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
  )

  let workingSetNumber = 0
  const activeOptionSet = setOptionsIndex != null ? exercise.sets[setOptionsIndex] : undefined
  const activeOptionKind = activeOptionSet
    ? activeOptionSet.dropEfforts
      ? 'drop-set'
      : activeOptionSet.setType === 'warmup'
        ? 'warmup'
        : activeOptionSet.amrap
          ? 'amrap'
          : 'working'
    : undefined

  return (
    <View testID="draft-exercise-row">
      {removeExercise ? (
        // Only the header captures exercise swipes. Set rows and inputs
        // remain outside this detector and keep their own interactions.
        <SwipeToDeleteRow onDelete={removeExercise} presentation="exerciseHeader">
          {header}
        </SwipeToDeleteRow>
      ) : (
        header
      )}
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
          {exercise.sets.some((set) => set.coachBodyweight) && (
            <UiText textRole="caption">
              Bodyweight targets are shown as 0 {unit} external load.
            </UiText>
          )}
          <View className="gap-compact">
            <View className="min-w-0 gap-compact" style={{ paddingHorizontal: gutter }}>
              <View className="w-full min-w-0 flex-row items-center gap-compact">
                <UiText textRole="caption" className="w-touch text-center">
                  {cardio ? '#' : 'Set'}
                </UiText>
                <UiText textRole="caption" className="min-w-0 flex-1 text-center">
                  {cardio ? 'Time' : unit}
                </UiText>
                {!cardio && (
                  <UiText textRole="caption" className="min-w-0 flex-1 text-center">
                    Reps
                  </UiText>
                )}
                <View className="w-touch" />
              </View>

              <View>
                {exercise.sets.map((set, setIndex) => {
                  const warmup = !cardio && set.setType === 'warmup'
                  const setNum = warmup ? null : ++workingSetNumber
                  const label = cardio ? setIndex + 1 : warmup ? 'Warm-up' : setNum!
                  const setName = warmup ? 'Warm-up set' : `Working set ${setNum}`
                  const canDelete = exercise.sets.length > 1
                  const deleteSet = () => deleteSetAt(setIndex)

                  const drops = cardio ? undefined : set.dropEfforts
                  const updateDrops = (dropEfforts: WorkoutSet['dropEfforts']) =>
                    onUpdateSets(
                      exercise.id,
                      exercise.sets.map((current, index) =>
                        index === setIndex ? { ...current, dropEfforts } : current
                      )
                    )

                  return (
                    <View key={`${exercise.id}-${setIndex}`}>
                      <SwipeToDeleteRow canDelete={canDelete} onDelete={deleteSet}>
                        <View className="min-h-touch w-full min-w-0 flex-row items-center gap-compact rounded-[10px] bg-background">
                          {cardio ? (
                            <View className="min-h-touch w-touch items-center justify-center">
                              <UiText textRole="caption" style={{ fontVariant: ['tabular-nums'] }}>
                                {setIndex + 1}
                              </UiText>
                            </View>
                          ) : (
                            <Button
                              variant="ghost"
                              density="compact"
                              className="w-touch px-0"
                              accessibilityLabel={`${drops ? `Drop set ${setNum ?? 'warm-up'}` : setName}${set.amrap ? ', AMRAP' : ''}, change set type`}
                              onPress={() => {
                                Keyboard.dismiss()
                                setSetOptionsIndex(setIndex)
                              }}
                            >
                              <UiText
                                textRole={warmup ? 'caption' : 'captionEmphasis'}
                                className={
                                  warmup
                                    ? 'text-center text-[#873e1e] dark:text-[#ffc6a5]'
                                    : 'text-center'
                                }
                                style={{ fontVariant: ['tabular-nums'] }}
                              >
                                {warmup ? 'W' : setNum}
                              </UiText>
                            </Button>
                          )}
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
                                <View className="min-w-0 flex-1 items-center justify-center">
                                  <View className="h-[38px] w-full items-center justify-center rounded-[7px] bg-surface">
                                    <UiText textRole="caption" style={{ fontSize: 11 }}>
                                      AMRAP
                                    </UiText>
                                  </View>
                                </View>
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
                            className="h-touch w-touch px-0"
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
                      {drops && (
                        <View>
                          {drops.map((drop, index) => {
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
                                <View className="min-h-touch w-full min-w-0 flex-row items-center gap-compact rounded-[10px] bg-background">
                                  <View className="min-h-touch w-touch items-center justify-center">
                                    <UiText
                                      textRole="captionEmphasis"
                                      className="text-center"
                                      style={{ fontVariant: ['tabular-nums'] }}
                                      accessibilityLabel={dropName}
                                    >
                                      {`↳ ${index + 1}`}
                                    </UiText>
                                  </View>
                                  <StrengthTargetInput
                                    mode="editor"
                                    field="weight"
                                    index={setIndex}
                                    accessibilityLabel={`Set ${label}, ${dropName} weight in ${unitName(unit)}`}
                                    weightUnit={unit}
                                    value={
                                      drop.weight == null ? null : displayLoad(drop.weight, unit)
                                    }
                                    onChange={(value) =>
                                      updateDrop('weight', canonicalLoad(value, unit))
                                    }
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
                                    className="h-touch w-touch px-0"
                                    accessibilityLabel={`Delete ${dropName.toLowerCase()} from set ${label}`}
                                    onPress={removeDrop}
                                  >
                                    <X size={16} color={colors.muted} aria-hidden />
                                  </Button>
                                </View>
                              </SwipeToDeleteRow>
                            )
                          })}
                          <Button
                            variant="ghost"
                            density="compact"
                            className="self-start px-field"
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
                        </View>
                      )}
                    </View>
                  )
                })}
              </View>
            </View>

            {cardio ? (
              <Button
                variant="ghost"
                className="w-full"
                onPress={() => onAddSet(exercise.id)}
                accessibilityLabel={`Add interval to ${exercise.name}`}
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
                  onAddSet={(setType) => onAddSet(exercise.id, setType)}
                  onAddDropSet={() => onAddSet(exercise.id, 'drop-set')}
                  onAddAmrapSet={
                    exercise.coachPrescription ? undefined : () => onAddSet(exercise.id, 'amrap')
                  }
                />
              </View>
            )}
          </View>
        </View>
      )}
      <View className="mx-2 border-b border-divider" />

      {setOptionsIndex != null && activeOptionSet && (
        <CadenceOverlay
          title="Set options"
          open
          onOpenChange={(open) => {
            if (!open) setSetOptionsIndex(null)
          }}
        >
          <ScrollView contentContainerClassName="gap-field">
            <SetTypeOptions
              selected={activeOptionKind}
              actions={{
                working: () => changeSetType(setOptionsIndex, 'working'),
                warmup: () => changeSetType(setOptionsIndex, 'warmup'),
                'drop-set': () => changeSetType(setOptionsIndex, 'drop-set'),
                amrap: exercise.coachPrescription
                  ? undefined
                  : () => changeSetType(setOptionsIndex, 'amrap'),
              }}
            />
            {exercise.sets.length > 1 && (
              <Button
                variant="ghost"
                accessibilityLabel="Delete set"
                onPress={() => {
                  const index = setOptionsIndex
                  setSetOptionsIndex(null)
                  deleteSetAt(index)
                }}
              >
                <UiText textRole="bodyDestructive">Delete set</UiText>
              </Button>
            )}
          </ScrollView>
        </CadenceOverlay>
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
          {onPairAsSuperset && pairPartnerName && (
            <Button
              variant="ghost"
              className="flex-row justify-start gap-field"
              accessibilityLabel={`Pair ${exercise.name} with ${pairPartnerName} as superset`}
              onPress={() => {
                onPairAsSuperset()
                setActionsOpen(false)
              }}
            >
              <Repeat size={20} color={colors.accent} aria-hidden />
              <UiText>Pair with {pairPartnerName}</UiText>
            </Button>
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
