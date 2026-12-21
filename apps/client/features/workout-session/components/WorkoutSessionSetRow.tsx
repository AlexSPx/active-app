import { memo, useRef, useState } from 'react'
import { View, Keyboard } from 'react-native'
import { displayLoad, canonicalLoad } from '../../../utils/load'
import { PlateCalculator } from './PlateCalculator'
import { SetCompletionButton } from './SetCompletionButton'
import { Button, StrengthTargetInput, SwipeToDeleteRow, UiText } from '../../../components/ui'
import { CadenceOverlay } from '../../../components/ui/CadenceOverlay'
import type { Set, DropEffort } from '../../../types/workout-session'
import type { WorkoutSessionActions } from '../hooks/useWorkoutSession'
import { EMPTY_DROP, isCompleteDrop } from '../utils'
import { sessionSetAppearance } from './sessionSetAppearance'
import { haptics } from '../../../utils/haptics'

type PreviousStrengthSet = { weight: number; reps: number }

interface WorkoutSessionSetRowProps {
  exerciseId: string
  set: Set
  barbellExerciseId?: string
  onPlateKeyboardAction?: (open: (() => void) | null) => void
  inputRef?: React.Ref<import('react-native').TextInputInstance>
  unit: 'kg' | 'lb'
  previousDrops?: PreviousStrengthSet[]
  previous?: PreviousStrengthSet
  workingSetNumber: number | null
  stackFields?: boolean
  showRir: boolean
  index: number
  isNext: boolean
  canDelete: boolean
  onUpdateSet: WorkoutSessionActions['updateSet']
  onToggleComplete: (set: Set) => void
  onRemoveSet: (setIndex: number) => void
}

export const WorkoutSessionSetRow = memo(function WorkoutSessionSetRow({
  exerciseId,
  set,
  barbellExerciseId,
  onPlateKeyboardAction,
  previous,
  unit,
  previousDrops,
  inputRef,
  workingSetNumber,
  stackFields = false,
  showRir,
  index,
  isNext,
  canDelete,
  onUpdateSet,
  onToggleComplete,
  onRemoveSet,
}: WorkoutSessionSetRowProps) {
  const [calculator, setCalculator] = useState<{ setId: string; effortIndex: number } | null>(null)
  const [optionsOpen, setOptionsOpen] = useState(false)
  const dropKeySeq = useRef(0)
  const dropKeysRef = useRef<string[]>([])
  const warmup = workingSetNumber === null
  const setName = warmup ? 'Warm-up set' : `Working set ${workingSetNumber}`
  const stagedSet = set.stagedSet?.technique === 'drop-set' ? set.stagedSet : undefined
  const effortCount = stagedSet?.efforts.length ?? 0
  while (dropKeysRef.current.length < effortCount) {
    dropKeysRef.current.push(`${set.id}-drop-${dropKeySeq.current++}`)
  }
  if (dropKeysRef.current.length > effortCount) {
    dropKeysRef.current.length = effortCount
  }
  const isDropSet = Boolean(stagedSet)
  const target = set.target && 'weight' in set.target ? set.target : undefined
  const canFillFromPlan = Boolean(
    target && !set.completed && (set.weight == null || (!set.amrap && set.reps == null))
  )
  const { background: rowBackground, highlighted: highlightRow } = sessionSetAppearance(
    set.completed,
    isNext
  )
  const rowClassName = `min-h-touch w-full min-w-0 flex-row ${stackFields ? 'flex-wrap' : ''} gap-compact rounded-[11px] items-center ${rowBackground}`

  const handleDelete = () => onRemoveSet(index)
  const handleChangeSetType = (setType: NonNullable<Set['setType']>) =>
    onUpdateSet(exerciseId, set.id, { setType })
  const handleChangeStagedSet = (nextStagedSet: Set['stagedSet']) =>
    onUpdateSet(exerciseId, set.id, { stagedSet: nextStagedSet })
  const handleCopyPrevious = (values: Partial<PreviousStrengthSet>) =>
    onUpdateSet(exerciseId, set.id, values)
  const handleUpdateField = (field: 'reps' | 'weight' | 'rir', value: number | null) =>
    onUpdateSet(exerciseId, set.id, { [field]: value })

  function updateEffort(effortIndex: number, values: Partial<DropEffort>) {
    if (!stagedSet) return
    handleChangeStagedSet({
      ...stagedSet,
      efforts: stagedSet.efforts.map((effort, idx) =>
        idx === effortIndex ? { ...effort, ...values } : effort
      ),
    })
  }

  const unitName = unit === 'lb' ? 'pounds' : 'kilograms'
  const displayWeight = (kg: number) => displayLoad(kg, unit)
  function renderPrevious(
    result: PreviousStrengthSet | undefined,
    current: DropEffort,
    label: string,
    copy: (values: Partial<PreviousStrengthSet>) => void,
    amrap = false
  ) {
    const valid = result && isCompleteDrop(result)
    const weight = valid ? displayWeight(result.weight) : null
    const text = valid ? `${weight} × ${result.reps}` : '—'
    const fillWeight = current.weight == null
    const fillReps = !amrap && current.reps == null
    if (!valid || set.completed || (!fillWeight && !fillReps))
      return (
        <View className="min-h-touch w-[58px] justify-center">
          <UiText
            textRole={set.completed ? 'captionOnSessionComplete' : 'caption'}
            className="text-center"
            style={{ fontVariant: ['tabular-nums'] }}
          >
            {text}
          </UiText>
        </View>
      )
    return (
      <Button
        variant="ghost"
        density="compact"
        className="min-h-touch w-[58px] px-0"
        accessibilityLabel={
          amrap
            ? `Copy previous weight for ${label}, ${weight} ${unitName}`
            : `Copy previous result for ${label}, ${weight} ${unitName}, ${result.reps} reps`
        }
        accessibilityHint="Only fills empty fields."
        onPress={() => {
          haptics.light()
          copy({
            ...(fillWeight && { weight: result.weight }),
            ...(fillReps && { reps: result.reps }),
          })
        }}
      >
        <UiText
          textRole="captionEmphasis"
          className="text-center"
          style={{ fontVariant: ['tabular-nums'] }}
        >
          {text}
        </UiText>
      </Button>
    )
  }

  function renderWeight(
    effortIndex: number,
    weight: number | null,
    label: string,
    onChange: (value: number | null) => void
  ) {
    const openCalculator = () => {
      Keyboard.dismiss()
      setCalculator({ setId: set.id, effortIndex })
    }
    return (
      <StrengthTargetInput
        mode="session"
        field="weight"
        index={index}
        inputRef={
          effortIndex === -1 && (set.weight == null || set.reps != null) ? inputRef : undefined
        }
        weightUnit={unit}
        accessibilityLabel={`${label} in ${unitName}`}
        value={weight == null ? null : displayWeight(weight)}
        completed={set.completed}
        isNext={highlightRow}
        onChange={(value) => onChange(canonicalLoad(value, unit))}
        onFocus={barbellExerciseId ? () => onPlateKeyboardAction?.(openCalculator) : undefined}
        onBlur={barbellExerciseId ? () => onPlateKeyboardAction?.(null) : undefined}
      />
    )
  }

  const activeEffort = calculator?.setId === set.id ? calculator.effortIndex : undefined
  const activeDrop =
    activeEffort != null && activeEffort >= 0 ? stagedSet?.efforts[activeEffort] : undefined

  return (
    <View className={isDropSet ? 'mb-field gap-compact' : 'mb-[3px]'}>
      {isDropSet && (
        <UiText
          textRole="captionEmphasis"
          className="w-full rounded-control bg-surface px-field py-compact"
        >
          {warmup ? 'Warm-up drop set' : `Drop set · Set ${workingSetNumber}`}
        </UiText>
      )}
      <SwipeToDeleteRow onDelete={handleDelete} canDelete={canDelete}>
        <View className={rowClassName}>
          {highlightRow && (
            <View
              pointerEvents="none"
              className="absolute inset-0 rounded-[11px] border-l-2 border-accent"
            />
          )}
          <Button
            variant="ghost"
            density="compact"
            className="w-touch px-0"
            accessibilityLabel={`${setName}${set.amrap ? ', AMRAP' : ''}${highlightRow ? ', up next' : ''}, change set type`}
            onPress={() => {
              Keyboard.dismiss()
              setOptionsOpen(true)
            }}
            accessibilityHint={
              canDelete
                ? 'Swipe left or use the Delete action to remove this set.'
                : 'At least one set is required.'
            }
            accessibilityActions={canDelete ? [{ name: 'delete', label: 'Delete set' }] : []}
            onAccessibilityAction={(event) => {
              if (canDelete && event.nativeEvent.actionName === 'delete') handleDelete()
            }}
          >
            <UiText
              textRole={
                set.completed ? 'captionOnSessionComplete' : warmup ? 'caption' : 'captionEmphasis'
              }
              className="text-center"
              style={{ fontVariant: ['tabular-nums'] }}
            >
              {isDropSet ? 'Start' : warmup ? 'W' : workingSetNumber}
              {set.amrap && ' A'}
            </UiText>
          </Button>
          {renderPrevious(previous, set, setName, handleCopyPrevious, set.amrap)}
          {stackFields && <View className="w-full" />}
          {renderWeight(-1, set.weight, `${setName} weight`, (value) =>
            handleUpdateField('weight', value)
          )}
          <StrengthTargetInput
            mode="session"
            field="reps"
            accessibilityLabel={`${setName} reps`}
            index={index}
            inputRef={set.weight != null && set.reps == null ? inputRef : undefined}
            value={set.reps}
            completed={set.completed}
            isNext={highlightRow}
            onChange={(value) => handleUpdateField('reps', value)}
          />
          {showRir && (
            <StrengthTargetInput
              mode="session"
              field="rir"
              accessibilityLabel={`${setName} reps in reserve`}
              index={index}
              value={set.rir}
              completed={set.completed}
              isNext={highlightRow}
              onChange={(value) => handleUpdateField('rir', value)}
            />
          )}
          <SetCompletionButton
            completed={set.completed}
            isNext={highlightRow}
            label={`${setName} completed`}
            onPress={() => onToggleComplete(set)}
          />
        </View>
      </SwipeToDeleteRow>
      {stagedSet && (
        <View className="gap-compact pb-compact">
          {stagedSet.efforts.map((effort, effortIndex) => {
            const effortName = `Drop ${effortIndex + 1}`
            const effortLabel = `${setName}, ${effortName.toLowerCase()}`
            const removeDrop = () => {
              dropKeysRef.current.splice(effortIndex, 1)
              const efforts = stagedSet.efforts.filter((_, idx) => idx !== effortIndex)
              handleChangeStagedSet(efforts.length ? { ...stagedSet, efforts } : null)
            }
            return (
              <SwipeToDeleteRow key={dropKeysRef.current[effortIndex]} onDelete={removeDrop}>
                <View className={rowClassName}>
                  <View className="min-h-action w-touch justify-center">
                    <UiText
                      textRole={set.completed ? 'captionOnSessionComplete' : 'captionEmphasis'}
                      className="text-center"
                      style={{ fontVariant: ['tabular-nums'] }}
                      accessibilityHint="Swipe left or use the Delete action to remove this drop."
                      accessibilityActions={[{ name: 'delete', label: 'Delete drop' }]}
                      onAccessibilityAction={(event) => {
                        if (event.nativeEvent.actionName === 'delete') removeDrop()
                      }}
                    >
                      {effortName}
                    </UiText>
                  </View>
                  {renderPrevious(previousDrops?.[effortIndex], effort, effortLabel, (values) =>
                    updateEffort(effortIndex, values)
                  )}
                  {stackFields && <View className="w-full" />}
                  {renderWeight(effortIndex, effort.weight, `${effortLabel} weight`, (weight) =>
                    updateEffort(effortIndex, { weight })
                  )}
                  <StrengthTargetInput
                    mode="session"
                    field="reps"
                    index={index}
                    accessibilityLabel={`${effortLabel} reps`}
                    value={effort.reps}
                    completed={set.completed}
                    isNext={highlightRow}
                    onChange={(reps) => updateEffort(effortIndex, { reps })}
                  />
                  {showRir && <View className="flex-1" />}
                  <View className="w-touch" />
                </View>
              </SwipeToDeleteRow>
            )
          })}
          <Button
            variant="ghost"
            density="compact"
            className="self-start"
            onPress={() => {
              haptics.light()
              handleChangeStagedSet({
                ...stagedSet,
                efforts: [...stagedSet.efforts, EMPTY_DROP],
              })
            }}
          >
            <UiText textRole="captionEmphasis">+ Add drop</UiText>
          </Button>
        </View>
      )}
      {optionsOpen && (
        <CadenceOverlay
          title={setName}
          open
          onOpenChange={(open) => {
            if (!open) setOptionsOpen(false)
          }}
        >
          {target && (
            <UiText textRole="bodyMuted" style={{ fontVariant: ['tabular-nums'] }}>
              Plan: {displayWeight(target.weight)} {unit} × {set.amrap ? 'AMRAP' : target.reps}
            </UiText>
          )}
          <View className="gap-compact">
            <UiText textRole="caption">Set type</UiText>
            <View className="flex-row gap-compact">
              <Button
                variant={!isDropSet && warmup ? 'selected' : 'surface'}
                shape="pill"
                density="compact"
                className="flex-1"
                accessibilityLabel="Warm-up"
                accessibilityState={{ selected: !isDropSet && warmup }}
                onPress={() => {
                  haptics.selection()
                  handleChangeSetType('warmup')
                  setOptionsOpen(false)
                }}
              >
                <UiText textRole={!isDropSet && warmup ? 'captionOnSecondary' : 'captionEmphasis'}>
                  Warm-up
                </UiText>
              </Button>
              <Button
                variant={!isDropSet && !warmup ? 'selected' : 'surface'}
                shape="pill"
                density="compact"
                className="flex-1"
                accessibilityLabel="Working set"
                accessibilityState={{ selected: !isDropSet && !warmup }}
                onPress={() => {
                  haptics.selection()
                  handleChangeSetType('working')
                  setOptionsOpen(false)
                }}
              >
                <UiText textRole={!isDropSet && !warmup ? 'captionOnSecondary' : 'captionEmphasis'}>
                  Working set
                </UiText>
              </Button>
              <Button
                variant={isDropSet ? 'selected' : 'surface'}
                shape="pill"
                density="compact"
                className="flex-1"
                accessibilityLabel="Drop set"
                accessibilityState={{ selected: isDropSet }}
                onPress={() => {
                  haptics.selection()
                  handleChangeStagedSet({
                    technique: 'drop-set',
                    efforts: stagedSet?.efforts ?? [EMPTY_DROP],
                  })
                  setOptionsOpen(false)
                }}
              >
                <UiText textRole={isDropSet ? 'captionOnSecondary' : 'captionEmphasis'}>
                  Drop set
                </UiText>
              </Button>
            </View>
          </View>
          {canFillFromPlan && target && (
            <Button
              variant="secondary"
              accessibilityLabel="Fill blanks from plan"
              onPress={() => {
                haptics.light()
                handleCopyPrevious({
                  ...(set.weight == null ? { weight: target.weight } : {}),
                  ...(!set.amrap && set.reps == null ? { reps: target.reps } : {}),
                })
                setOptionsOpen(false)
              }}
            >
              Fill blanks from plan
            </Button>
          )}
          {canDelete && (
            <Button
              variant="ghost"
              accessibilityLabel="Remove set"
              onPress={() => {
                setOptionsOpen(false)
                handleDelete()
              }}
            >
              <UiText textRole="bodyDestructive">Remove set</UiText>
            </Button>
          )}
        </CadenceOverlay>
      )}
      {barbellExerciseId && activeEffort != null && (activeEffort < 0 || activeDrop) && (
        <PlateCalculator
          key={`${set.id}:${activeEffort}`}
          exerciseId={barbellExerciseId}
          weight={activeDrop ? activeDrop.weight : set.weight}
          previousWeight={
            activeEffort > 0
              ? (stagedSet?.efforts[activeEffort - 1]?.weight ?? null)
              : activeEffort === 0
                ? set.weight
                : null
          }
          onClose={() => setCalculator(null)}
          onApply={(weight) => {
            if (activeEffort < 0) handleUpdateField('weight', weight)
            else updateEffort(activeEffort, { weight })
            setCalculator(null)
          }}
        />
      )}
    </View>
  )
})
