import { useRef, useState } from 'react'
import { Alert, View } from 'react-native'
import { Button, UiText } from '../../../components/ui/Controls'
import { Plus } from '../../../components/ui/icons'
import { useCadenceColors } from '../../../components/ui/useCadenceColors'

export interface WorkoutActionsProps {
  completed: number
  total: number
  onAddExercise?: () => void
  onFinishWorkout: (notes?: string) => Promise<boolean>
  onCancelWorkout?: () => void
  onGoBack: () => void
}

export function WorkoutActions({
  completed,
  total,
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

  const review = () => {
    if (finishingRef.current) return
    if (!completed) {
      Alert.alert(
        'No sets checked',
        'Check off at least one set or interval to save this workout. Your entries are still here.',
        [{ text: 'Keep training' }]
      )
      return
    }
    if (completed === total) return handleFinishWorkout()
    Alert.alert(
      'Finish a partial workout?',
      `${completed} of ${total} checked. The other ${total - completed} won’t be saved, even if you typed values.`,
      [
        { text: 'Keep training', style: 'cancel' },
        { text: `Save ${completed} checked`, onPress: handleFinishWorkout },
      ],
      { cancelable: true }
    )
  }

  const options = () =>
    Alert.alert(
      'Workout options',
      'Your workout stays active until you finish or discard it.',
      [
        { text: 'Keep training', style: 'cancel' },
        {
          text: 'Discard workout…',
          style: 'destructive',
          onPress: () =>
            Alert.alert(
              'Discard workout?',
              'All sets in this workout will be lost.',
              [
                { text: 'Keep training', style: 'cancel' },
                {
                  text: 'Discard workout',
                  style: 'destructive',
                  onPress: () => {
                    if (finishingRef.current || !onCancelWorkout) return
                    onCancelWorkout()
                    onGoBack()
                  },
                },
              ],
              { cancelable: true }
            ),
        },
      ],
      { cancelable: true }
    )

  return (
    <View className="flex-row items-center gap-compact border-t border-divider py-compact">
      {onCancelWorkout && (
        <Button
          variant="ghost"
          className="w-action"
          accessibilityLabel="Workout options"
          disabled={isFinishing}
          onPress={options}
        >
          <UiText textRole="bodyEmphasis">•••</UiText>
        </Button>
      )}
      {onAddExercise && (
        <Button
          variant="secondary"
          density="compact"
          className="min-h-action flex-1 flex-row gap-compact"
          disabled={isFinishing}
          accessibilityLabel="Add exercise"
          onPress={onAddExercise}
        >
          <Plus size={16} color={colors.accent} aria-hidden />
          <UiText textRole="captionOnSecondary">Exercise</UiText>
        </Button>
      )}
      <Button
        className="min-h-action flex-1 rounded-full"
        onPress={review}
        loading={isFinishing}
        accessibilityLabel="Finish workout"
      >
        <UiText textRole="buttonOnAccent">{isFinishing ? 'Saving…' : 'Finish'}</UiText>
      </Button>
    </View>
  )
}
