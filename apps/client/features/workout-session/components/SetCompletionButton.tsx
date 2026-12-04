import { Pressable, View } from 'react-native'
import { Check } from '../../../components/ui/icons'
import { useCadenceColors } from '../../../components/ui'

export function SetCompletionButton({
  completed,
  isNext,
  label,
  onPress,
}: {
  completed: boolean
  isNext: boolean
  label: string
  onPress: () => void
}) {
  const colors = useCadenceColors()
  return (
    <Pressable
      className="h-action w-action items-center justify-center rounded-full active:opacity-70 focus:border focus:border-accent"
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked: completed }}
      onPress={onPress}
    >
      <View
        className={`h-7 w-7 items-center justify-center ${completed ? 'rounded-md bg-accent' : isNext ? 'rounded-full bg-accent' : 'rounded-full border border-divider'}`}
      >
        <Check size={16} color={completed || isNext ? colors.onAccent : colors.muted} aria-hidden />
      </View>
    </Pressable>
  )
}
