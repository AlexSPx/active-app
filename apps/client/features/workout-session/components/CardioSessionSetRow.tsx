import { memo } from 'react'
import { Alert, Pressable, View } from 'react-native'
import { SetCompletionButton } from './SetCompletionButton'
import { Button, DurationTargetInput, SwipeToDeleteRow, UiText } from '../../../components/ui'
import type { Set } from '../../../types/workout-session'
import { sessionSetAppearance } from './sessionSetAppearance'
import { haptics } from '../../../utils/haptics'

interface CardioSessionSetRowProps {
  inputRef?: React.Ref<import('react-native').TextInputInstance>
  previous?: number
  set: Set
  index: number
  isNext: boolean
  canDelete: boolean
  onUpdateDuration: (setId: string, seconds: number) => void
  onToggleComplete: (setId: string) => void
  onRemoveSet: (setIndex: number) => void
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
  onRemoveSet,
}: CardioSessionSetRowProps) {
  const { background, highlighted } = sessionSetAppearance(set.completed, isNext)
  const handleDelete = () => onRemoveSet(index)
  const handleUpdateDuration = (seconds: number) => onUpdateDuration(set.id, seconds)
  return (
    <SwipeToDeleteRow onDelete={handleDelete} canDelete={canDelete}>
      <View
        className={`w-full min-w-0 flex-row items-center gap-compact rounded-[11px] ${background}`}
      >
        {highlighted && (
          <View
            pointerEvents="none"
            className="absolute inset-0 rounded-[11px] border-l-2 border-accent"
          />
        )}
        <Pressable
          className="min-h-touch w-touch items-center justify-center"
          accessibilityRole="button"
          accessibilityLabel={`Options for interval ${index + 1}`}
          onPress={() => {
            const seconds = set.target && 'seconds' in set.target ? set.target.seconds : undefined
            Alert.alert(`Interval ${index + 1}`, seconds ? `Plan: ${seconds} seconds` : undefined, [
              { text: 'Close', style: 'cancel' },
              ...(seconds && !set.completed && !set.durationSeconds
                ? [{ text: 'Use planned time', onPress: () => handleUpdateDuration(seconds) }]
                : []),
              ...(canDelete
                ? [
                    {
                      text: 'Remove interval',
                      style: 'destructive' as const,
                      onPress: handleDelete,
                    },
                  ]
                : []),
            ])
          }}
        >
          <UiText
            textRole={
              set.completed
                ? 'captionOnSessionComplete'
                : highlighted
                  ? 'captionEmphasis'
                  : 'caption'
            }
            style={{ fontVariant: ['tabular-nums'] }}
            accessibilityLabel={`Interval ${index + 1}${highlighted ? ', up next' : ''}`}
            accessibilityHint={
              canDelete
                ? 'Swipe left or use the Delete action to remove this interval.'
                : 'At least one interval is required.'
            }
            accessibilityActions={canDelete ? [{ name: 'delete', label: 'Delete interval' }] : []}
            onAccessibilityAction={(event) => {
              if (canDelete && event.nativeEvent.actionName === 'delete') handleDelete()
            }}
          >
            {index + 1}
          </UiText>
        </Pressable>
        {previous != null && Number.isSafeInteger(previous) && previous > 0 && set.completed ? (
          <UiText
            textRole="captionOnSessionComplete"
            className="w-[72px] text-center"
            style={{ fontVariant: ['tabular-nums'] }}
            accessibilityLabel={`Previous interval, ${previous} seconds`}
          >
            {Math.floor(previous / 60)}:{String(previous % 60).padStart(2, '0')}
          </UiText>
        ) : previous != null && Number.isSafeInteger(previous) && previous > 0 ? (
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
            onPress={() => {
              haptics.light()
              handleUpdateDuration(previous)
            }}
          >
            <UiText textRole="captionEmphasis" style={{ fontVariant: ['tabular-nums'] }}>
              {Math.floor(previous / 60)}:{String(previous % 60).padStart(2, '0')}
            </UiText>
          </Button>
        ) : (
          <UiText
            textRole={set.completed ? 'captionOnSessionComplete' : 'caption'}
            className="w-[72px] text-center"
          >
            —
          </UiText>
        )}
        <DurationTargetInput
          inputRef={inputRef}
          mode="session"
          index={index}
          seconds={set.durationSeconds ?? 0}
          completed={set.completed}
          isNext={highlighted}
          onChange={handleUpdateDuration}
        />
        <SetCompletionButton
          completed={set.completed}
          isNext={highlighted}
          label={`Interval ${index + 1} completed`}
          onPress={() => onToggleComplete(set.id)}
        />
      </View>
    </SwipeToDeleteRow>
  )
})

export default CardioSessionSetRow
