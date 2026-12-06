import { memo, useState } from 'react'
import { View, Alert, Keyboard } from 'react-native'
import { PlateCalculator } from './PlateCalculator'
import { SetCompletionButton } from './SetCompletionButton'
import { Button, StrengthTargetInput, SwipeToDeleteRow, UiText } from '../../../components/ui'
import type { Set, DropEffort } from '../../../types/workout-session'
import { EMPTY_DROP } from '../utils'

type PreviousStrengthSet = { weight: number; reps: number }

interface WorkoutSessionSetRowProps {
  set: Set
  barbellExerciseId?: string
  onPlateKeyboardAction?: (open: (() => void) | null) => void
  previous?: PreviousStrengthSet
  onCopyPrevious: (values: PreviousStrengthSet) => void
  workingSetNumber: number | null
  showRir: boolean
  onChangeSetType: (type: NonNullable<Set['setType']>) => void
  onChangeStagedSet: (stagedSet: Set['stagedSet']) => void
  index: number
  isNext: boolean
  canDelete: boolean
  onUpdateSet: (field: 'reps' | 'weight' | 'rir', value: number | null) => void
  onToggleComplete: () => void
  onDelete: () => void
}

export const WorkoutSessionSetRow = memo(
  function WorkoutSessionSetRow({
    set,
    barbellExerciseId,
    onPlateKeyboardAction,
    previous,
    onCopyPrevious,
    workingSetNumber,
    showRir,
    onChangeSetType,
    onChangeStagedSet,
    index,
    isNext,
    canDelete,
    onUpdateSet,
    onToggleComplete,
    onDelete,
  }: WorkoutSessionSetRowProps) {
    const [calculator, setCalculator] = useState<{ setId: string; effortIndex: number } | null>(
      null
    )
    const warmup = workingSetNumber === null
    const setName = warmup ? 'Warm-up set' : `Working set ${workingSetNumber}`
    const stagedSet = set.stagedSet?.technique === 'drop-set' ? set.stagedSet : undefined
    const isDropSet = Boolean(stagedSet)
    const highlightRow = isNext && !isDropSet
    const rowBackground = highlightRow
      ? 'bg-raised'
      : set.completed
        ? 'bg-surface'
        : 'bg-background'
    const rowClassName = `min-h-action w-full min-w-0 flex-row gap-compact rounded-control items-center ${rowBackground}`

    function updateEffort(effortIndex: number, values: Partial<DropEffort>) {
      if (!stagedSet) return
      onChangeStagedSet({
        ...stagedSet,
        efforts: stagedSet.efforts.map((effort, index) =>
          index === effortIndex ? { ...effort, ...values } : effort
        ),
      })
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
          accessibilityLabel={`${label} in kilograms`}
          value={weight}
          completed={set.completed}
          isNext={highlightRow}
          onChange={onChange}
          onFocus={barbellExerciseId ? () => onPlateKeyboardAction?.(openCalculator) : undefined}
          onBlur={barbellExerciseId ? () => onPlateKeyboardAction?.(null) : undefined}
        />
      )
    }

    const activeEffort = calculator?.setId === set.id ? calculator.effortIndex : undefined
    const activeDrop =
      activeEffort != null && activeEffort >= 0 ? stagedSet?.efforts[activeEffort] : undefined

    return (
      <View className={isDropSet ? 'mb-field gap-compact' : undefined}>
        {isDropSet && (
          <UiText
            textRole="captionEmphasis"
            className="w-full rounded-control bg-surface px-field py-compact"
          >
            {warmup ? 'Warm-up drop set' : `Drop set · Set ${workingSetNumber}`}
          </UiText>
        )}
        <SwipeToDeleteRow onDelete={onDelete} canDelete={canDelete}>
          <View className={rowClassName}>
            {warmup && !isDropSet && (
              <View
                pointerEvents="none"
                className="absolute inset-0 rounded-control bg-accent/10"
              />
            )}
            <Button
              variant="ghost"
              density="compact"
              className="w-[72px]"
              accessibilityLabel={`${setName}${set.amrap ? ', AMRAP' : ''}${isNext ? ', up next' : ''}, change set type`}
              onPress={() =>
                Alert.alert(
                  'Set type',
                  undefined,
                  [
                    { text: 'Warm-up', onPress: () => onChangeSetType('warmup') },
                    { text: 'Working set', onPress: () => onChangeSetType('working') },
                    {
                      text: 'Drop set',
                      onPress: () =>
                        onChangeStagedSet({
                          technique: 'drop-set',
                          efforts: stagedSet?.efforts ?? [EMPTY_DROP],
                        }),
                    },
                  ],
                  { cancelable: true }
                )
              }
              accessibilityHint={
                canDelete
                  ? 'Swipe left or use the Delete action to remove this set.'
                  : 'At least one set is required.'
              }
              accessibilityActions={canDelete ? [{ name: 'delete', label: 'Delete set' }] : []}
              onAccessibilityAction={(event) => {
                if (canDelete && event.nativeEvent.actionName === 'delete') onDelete()
              }}
            >
              <UiText textRole={warmup ? 'caption' : 'captionEmphasis'} className="text-center">
                {isDropSet ? 'Start' : warmup ? 'Warm-up' : workingSetNumber}
                {set.amrap && '\nAMRAP'}
              </UiText>
            </Button>
            {previous && !set.completed ? (
              <Button
                variant="ghost"
                density="compact"
                className="min-h-action w-[72px]"
                accessibilityLabel={
                  set.amrap
                    ? `Copy previous weight for ${setName}, ${previous.weight} kilograms`
                    : `Copy previous result for ${setName}, ${previous.weight} kilograms, ${previous.reps} reps`
                }
                onPress={() =>
                  set.amrap ? onUpdateSet('weight', previous.weight) : onCopyPrevious(previous)
                }
              >
                <UiText textRole="captionEmphasis">
                  {previous.weight} × {previous.reps}
                </UiText>
              </Button>
            ) : (
              <View className="min-h-action w-[72px] justify-center">
                <UiText textRole="caption" className="text-center">
                  {previous ? `${previous.weight} × ${previous.reps}` : '—'}
                </UiText>
              </View>
            )}
            {renderWeight(-1, set.weight, `${setName} weight`, (value) =>
              onUpdateSet('weight', value)
            )}
            <StrengthTargetInput
              mode="session"
              field="reps"
              index={index}
              value={set.reps}
              completed={set.completed}
              isNext={highlightRow}
              onChange={(value) => onUpdateSet('reps', value)}
            />
            {showRir && (
              <StrengthTargetInput
                mode="session"
                field="rir"
                index={index}
                value={set.rir}
                completed={set.completed}
                isNext={highlightRow}
                onChange={(value) => onUpdateSet('rir', value)}
              />
            )}
            <SetCompletionButton
              completed={set.completed}
              isNext={isNext}
              label={`${setName} completed`}
              onPress={onToggleComplete}
            />
          </View>
        </SwipeToDeleteRow>
        {stagedSet && (
          <View className="gap-compact pb-compact">
            {stagedSet.efforts.map((effort, effortIndex) => {
              const effortName = `Drop ${effortIndex + 1}`
              const effortLabel = `${setName}, ${effortName.toLowerCase()}`
              const removeDrop = () => {
                const efforts = stagedSet.efforts.filter((_, index) => index !== effortIndex)
                onChangeStagedSet(efforts.length ? { ...stagedSet, efforts } : null)
              }
              return (
                <SwipeToDeleteRow key={effortIndex} onDelete={removeDrop}>
                  <View className={rowClassName}>
                    <View className="min-h-action w-[72px] justify-center">
                      <UiText
                        textRole="captionEmphasis"
                        className="text-center"
                        accessibilityHint="Swipe left or use the Delete action to remove this drop."
                        accessibilityActions={[{ name: 'delete', label: 'Delete drop' }]}
                        onAccessibilityAction={(event) => {
                          if (event.nativeEvent.actionName === 'delete') removeDrop()
                        }}
                      >
                        {effortName}
                      </UiText>
                    </View>
                    <View className="min-h-action w-[72px] justify-center">
                      <UiText textRole="caption" className="text-center">
                        —
                      </UiText>
                    </View>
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
                    <View className="w-action" />
                  </View>
                </SwipeToDeleteRow>
              )
            })}
            <Button
              variant="ghost"
              density="compact"
              className="self-start"
              onPress={() =>
                onChangeStagedSet({
                  ...stagedSet,
                  efforts: [...stagedSet.efforts, EMPTY_DROP],
                })
              }
            >
              <UiText textRole="captionEmphasis">+ Add drop</UiText>
            </Button>
          </View>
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
              if (activeEffort < 0) onUpdateSet('weight', weight)
              else updateEffort(activeEffort, { weight })
              setCalculator(null)
            }}
          />
        )}
      </View>
    )
  },
  (prevProps, nextProps) => {
    // Only re-render if set data has changed
    return (
      prevProps.set.id === nextProps.set.id &&
      prevProps.barbellExerciseId === nextProps.barbellExerciseId &&
      prevProps.onPlateKeyboardAction === nextProps.onPlateKeyboardAction &&
      prevProps.previous?.weight === nextProps.previous?.weight &&
      prevProps.previous?.reps === nextProps.previous?.reps &&
      prevProps.set.weight === nextProps.set.weight &&
      prevProps.set.reps === nextProps.set.reps &&
      prevProps.showRir === nextProps.showRir &&
      prevProps.set.rir === nextProps.set.rir &&
      prevProps.set.stagedSet === nextProps.set.stagedSet &&
      prevProps.set.amrap === nextProps.set.amrap &&
      prevProps.set.completed === nextProps.set.completed &&
      prevProps.workingSetNumber === nextProps.workingSetNumber &&
      prevProps.index === nextProps.index &&
      prevProps.isNext === nextProps.isNext &&
      prevProps.canDelete === nextProps.canDelete
    )
  }
)
