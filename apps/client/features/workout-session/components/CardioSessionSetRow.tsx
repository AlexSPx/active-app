import { memo } from 'react'
import { View } from 'react-native'
import { SetCompletionButton } from './SetCompletionButton'
import { Button, DurationTargetInput, SwipeToDeleteRow, UiText } from '../../../components/ui'
import type { Set } from '../../../types/workout-session'

interface CardioSessionSetRowProps {
  inputRef?: React.Ref<import('react-native').TextInputInstance>
  previous?: number
  set: Set
  index: number
  isNext: boolean
  canDelete: boolean
  onUpdateDuration: (seconds: number) => void
  onToggleComplete: () => void
  onDelete: () => void
}

export const CardioSessionSetRow = memo(function CardioSessionSetRow({
  set,
  previous,
  inputRef,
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
        {previous != null && Number.isSafeInteger(previous) && previous > 0 ? (
          <Button
            variant="ghost"
            density="compact"
            className="min-h-action w-[72px]"
            disabled={set.completed || !!set.durationSeconds}
            accessibilityLabel={
              set.completed || set.durationSeconds
                ? `Previous interval, ${previous} seconds`
                : `Copy previous interval ${index + 1}, ${previous} seconds`
            }
            onPress={() => onUpdateDuration(previous)}
          >
            <UiText textRole="captionEmphasis">
              {Math.floor(previous / 60)}:{String(previous % 60).padStart(2, '0')}
            </UiText>
          </Button>
        ) : (
          <UiText textRole="caption" className="w-[72px] text-center">
            —
          </UiText>
        )}
        <DurationTargetInput
          inputRef={inputRef}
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
})

export default CardioSessionSetRow
