import { useRef, useState } from 'react'
import { Alert, View } from 'react-native'
import { Button, UiText } from '../../../components/ui/Controls'
import { Plus } from '../../../components/ui/icons'
import { useCadenceColors } from '../../../components/ui/useCadenceColors'

export interface WorkoutActionsProps {
  onAddExercise?: () => void
  onFinishWorkout: (notes?: string) => Promise<boolean>
  onCancelWorkout?: () => void
  onGoBack: () => void
}

export function WorkoutActions({
  onAddExercise,
  onFinishWorkout,
  onCancelWorkout,
  onGoBack,
}: WorkoutActionsProps) {
  const colors = useCadenceColors()
  const finishingRef = useRef(false)
  const [isFinishing, setIsFinishing] = useState(false)

  const handleFinishWorkout = async () => {
    if (finishingRef.current) return
    finishingRef.current = true
    setIsFinishing(true)

    try {
      if (await onFinishWorkout()) {
        onGoBack()
        return
      }
    } catch (error) {
      finishingRef.current = false
      setIsFinishing(false)
      throw error
    }

    finishingRef.current = false
    setIsFinishing(false)
  }

  return (
    <View className="gap-compact border-t border-divider pt-field">
      {onAddExercise && (
        <Button
          variant="secondary"
          className="h-action flex-row gap-compact"
          accessibilityLabel="Add exercise"
          onPress={onAddExercise}
        >
          <Plus size={18} color={colors.accent} aria-hidden />
          <UiText textRole="captionEmphasis">Add exercise</UiText>
        </Button>
      )}

      <View className="flex-row items-center gap-field">
        <Button
          className="min-h-action flex-1 rounded-full"
          onPress={handleFinishWorkout}
          loading={isFinishing}
          accessibilityLabel="Finish workout"
        >
          <UiText textRole="buttonOnAccent">{isFinishing ? 'Saving…' : 'Finish'}</UiText>
        </Button>

        {onCancelWorkout && (
          <Button
            variant="ghost"
            className="min-h-action flex-1"
            accessibilityLabel="Cancel workout"
            disabled={isFinishing}
            onPress={() => {
              Alert.alert(
                'Discard workout?',
                'All sets in this workout will be lost.',
                [
                  { text: 'Keep training', style: 'cancel' },
                  {
                    text: 'Discard workout',
                    style: 'destructive',
                    onPress: () => {
                      if (finishingRef.current) return
                      onCancelWorkout()
                      onGoBack()
                    },
                  },
                ],
                { cancelable: true }
              )
            }}
          >
            <UiText textRole="captionDestructive">Cancel</UiText>
          </Button>
        )}
      </View>
    </View>
  )
}
