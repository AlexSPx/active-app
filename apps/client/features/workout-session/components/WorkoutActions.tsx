import { useRef, useState } from 'react'
import { View } from 'react-native'
import { Button, UiText } from '../../../components/ui/Controls'
import { Plus } from '../../../components/ui/icons'
import { useCadenceColors } from '../../../components/ui/useCadenceColors'

export interface WorkoutActionsProps {
  completedSets: number
  totalSets: number
  onAddExercise?: () => void
  onFinishWorkout: (notes?: string) => Promise<boolean>
  onCancelWorkout?: () => void
  onGoBack: () => void
}

export function WorkoutActions({
  completedSets,
  totalSets,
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

      <View className="flex-row flex-wrap items-center justify-between gap-field">
        {totalSets > 0 && (
          <View className="min-w-[104px] flex-1 gap-compact">
            <UiText textRole="caption" accessibilityLiveRegion="polite">
              {completedSets} of {totalSets} complete
            </UiText>
            <View className="flex-row gap-compact" aria-hidden>
              {totalSets <= 12 ? (
                Array.from({ length: totalSets }, (_, index) => (
                  <View
                    key={index}
                    className={`h-1.5 flex-1 rounded-full ${index < completedSets ? 'bg-accent' : 'bg-divider'}`}
                  />
                ))
              ) : (
                <View className="h-1.5 flex-1 overflow-hidden rounded-full bg-divider">
                  <View
                    className="h-full rounded-full bg-accent"
                    style={{ width: `${(completedSets / totalSets) * 100}%` }}
                  />
                </View>
              )}
            </View>
          </View>
        )}
        <Button
          className="min-h-action rounded-full"
          onPress={handleFinishWorkout}
          loading={isFinishing}
          accessibilityLabel="Finish workout"
        >
          <UiText textRole="buttonOnAccent">{isFinishing ? 'Saving…' : 'Finish workout'}</UiText>
        </Button>
      </View>

      {onCancelWorkout && (
        <Button
          variant="ghost"
          disabled={isFinishing}
          onPress={() => {
            onCancelWorkout()
            onGoBack()
          }}
        >
          <UiText textRole="captionDestructive">Cancel workout</UiText>
        </Button>
      )}
    </View>
  )
}
