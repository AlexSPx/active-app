import { useRef, useState } from 'react'
import { router } from 'expo-router'
import { Alert, Keyboard, View } from 'react-native'
import { Button, UiText } from '../../../components/ui/Controls'
import { ActionMenu } from '../../../components/ui/ActionMenu'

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

  const discard = () =>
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
    )

  return (
    <View className="flex-row items-center gap-[10px] py-compact">
      {total > completed && (
        <Button
          variant="secondary"
          className="min-h-action flex-1"
          disabled={isFinishing}
          accessibilityLabel="Open workout Coach"
          onPress={() => {
            Keyboard.dismiss()
            router.push('/coach')
          }}
        >
          <UiText textRole="captionOnSecondary">Coach</UiText>
        </Button>
      )}
      <Button
        className="min-h-action flex-1"
        onPress={review}
        loading={isFinishing}
        accessibilityLabel="Finish workout"
      >
        <UiText textRole="buttonOnAccent" style={{ fontSize: 15 }}>
          {isFinishing ? 'Saving…' : 'Finish'}
        </UiText>
      </Button>
      {(onCancelWorkout || onAddExercise) && (
        <View className="rounded-full bg-surface">
          <ActionMenu
            label="Workout options"
            disabled={isFinishing}
            actions={[
              ...(onAddExercise ? [{ label: 'Add exercise', onPress: onAddExercise }] : []),
              ...(onCancelWorkout
                ? [{ label: 'Discard workout…', destructive: true, onPress: discard }]
                : []),
            ]}
          />
        </View>
      )}
    </View>
  )
}
