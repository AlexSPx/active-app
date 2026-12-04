import { memo } from 'react'
import { View } from 'react-native'
import { SetCompletionButton } from './SetCompletionButton'
import { DurationTargetInput, SwipeToDeleteRow, UiText } from '../../../components/ui'
import type { Set } from '../../../types/workout-session'

interface CardioSessionSetRowProps {
  set: Set
  index: number
  isNext: boolean
  canDelete: boolean
  onUpdateDuration: (seconds: number) => void
  onToggleComplete: () => void
  onDelete: () => void
}

export const CardioSessionSetRow = memo(
  function CardioSessionSetRow({
    set,
    index,
    isNext,
    canDelete,
    onUpdateDuration,
    onToggleComplete,
    onDelete,
  }: CardioSessionSetRowProps) {
    return (
      <SwipeToDeleteRow onDelete={onDelete} canDelete={canDelete}>
        <View
          className={`w-full min-w-0 flex-row items-center gap-compact rounded-control ${isNext ? 'bg-raised' : set.completed ? 'bg-surface' : 'bg-background'}`}
        >
          <View className="w-7 items-center">
            <UiText
              textRole={isNext ? 'captionEmphasis' : 'caption'}
              accessibilityLabel={`Interval ${index + 1}${isNext ? ', up next' : ''}`}
              accessibilityHint={
                canDelete
                  ? 'Swipe left or use the Delete action to remove this interval.'
                  : 'At least one interval is required.'
              }
              accessibilityActions={canDelete ? [{ name: 'delete', label: 'Delete interval' }] : []}
              onAccessibilityAction={(event) => {
                if (canDelete && event.nativeEvent.actionName === 'delete') onDelete()
              }}
            >
              {index + 1}
            </UiText>
          </View>
          <DurationTargetInput
            mode="session"
            index={index}
            seconds={set.durationSeconds ?? 0}
            completed={set.completed}
            isNext={isNext}
            onChange={onUpdateDuration}
          />
          <SetCompletionButton
            completed={set.completed}
            isNext={isNext}
            label={`Interval ${index + 1} completed`}
            onPress={onToggleComplete}
          />
        </View>
      </SwipeToDeleteRow>
    )
  },
  (prev, next) => {
    return (
      prev.set.id === next.set.id &&
      prev.set.durationSeconds === next.set.durationSeconds &&
      prev.set.completed === next.set.completed &&
      prev.index === next.index &&
      prev.isNext === next.isNext &&
      prev.canDelete === next.canDelete
    )
  }
)

export default CardioSessionSetRow
