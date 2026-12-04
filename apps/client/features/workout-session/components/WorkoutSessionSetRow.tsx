import { memo } from 'react'
import { View } from 'react-native'
import { SetCompletionButton } from './SetCompletionButton'
import { Button, StrengthTargetInput, SwipeToDeleteRow, UiText } from '../../../components/ui'
import type { Set } from '../../../types/workout-session'

type PreviousStrengthSet = { weight: number; reps: number }

interface WorkoutSessionSetRowProps {
  set: Set
  previous?: PreviousStrengthSet
  onCopyPrevious: (values: PreviousStrengthSet) => void
  index: number
  isNext: boolean
  canDelete: boolean
  onUpdateSet: (field: 'reps' | 'weight', value: number | null) => void
  onToggleComplete: () => void
  onDelete: () => void
}

export const WorkoutSessionSetRow = memo(
  function WorkoutSessionSetRow({
    set,
    previous,
    onCopyPrevious,
    index,
    isNext,
    canDelete,
    onUpdateSet,
    onToggleComplete,
    onDelete,
  }: WorkoutSessionSetRowProps) {
    return (
      <SwipeToDeleteRow onDelete={onDelete} canDelete={canDelete}>
        <View
          className={`w-full min-w-0 flex-row items-center gap-compact rounded-control ${isNext ? 'bg-raised' : set.completed ? 'bg-surface' : 'bg-background'}`}
        >
          <View className="w-7 items-center">
            <UiText
              textRole={isNext ? 'captionEmphasis' : 'caption'}
              accessibilityLabel={`Set ${index + 1}${isNext ? ', up next' : ''}`}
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
              {index + 1}
            </UiText>
          </View>
          {previous && !set.completed ? (
            <Button
              variant="ghost"
              density="compact"
              className="min-h-action w-[72px]"
              accessibilityLabel={`Copy previous set ${index + 1}, ${previous.weight} kilograms, ${previous.reps} reps`}
              onPress={() => onCopyPrevious(previous)}
            >
              <UiText textRole="captionEmphasis">
                {previous.weight} × {previous.reps}
              </UiText>
            </Button>
          ) : (
            <UiText textRole="caption" className="w-[72px] text-center">
              {previous ? `${previous.weight} × ${previous.reps}` : '—'}
            </UiText>
          )}
          <StrengthTargetInput
            mode="session"
            field="weight"
            index={index}
            value={set.weight}
            completed={set.completed}
            isNext={isNext}
            onChange={(value) => onUpdateSet('weight', value)}
          />
          <StrengthTargetInput
            mode="session"
            field="reps"
            index={index}
            value={set.reps}
            completed={set.completed}
            isNext={isNext}
            onChange={(value) => onUpdateSet('reps', value)}
          />
          <SetCompletionButton
            completed={set.completed}
            isNext={isNext}
            label={`Set ${index + 1} completed`}
            onPress={onToggleComplete}
          />
        </View>
      </SwipeToDeleteRow>
    )
  },
  (prevProps, nextProps) => {
    // Only re-render if set data has changed
    return (
      prevProps.set.id === nextProps.set.id &&
      prevProps.previous?.weight === nextProps.previous?.weight &&
      prevProps.previous?.reps === nextProps.previous?.reps &&
      prevProps.set.weight === nextProps.set.weight &&
      prevProps.set.reps === nextProps.set.reps &&
      prevProps.set.completed === nextProps.set.completed &&
      prevProps.index === nextProps.index &&
      prevProps.isNext === nextProps.isNext &&
      prevProps.canDelete === nextProps.canDelete
    )
  }
)
