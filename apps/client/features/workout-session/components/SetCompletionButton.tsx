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
      className="h-touch w-touch items-center justify-center rounded-full active:opacity-70 focus:border focus:border-accent"
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      aria-checked={completed}
      accessibilityState={{ checked: completed }}
      onPress={onPress}
    >
      <View
        className={`h-[21px] w-[21px] items-center justify-center ${completed ? 'rounded-md bg-accent' : isNext ? 'rounded-full border-2 border-accent' : 'rounded-full border border-muted'}`}
      >
        {completed && <Check size={16} color={colors.onAccent} aria-hidden />}
      </View>
    </Pressable>
  )
}
