import { Pressable, View } from 'react-native'
import { Check } from '../../../components/ui/icons'
import { useCadenceColors } from '../../../components/ui'
import { useCSSVariable } from 'uniwind'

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
  const completionInk = useCSSVariable('--color-session-complete')
  const checkColor = typeof completionInk === 'string' ? completionInk : colors.onAccent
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
        className={`h-[21px] w-[21px] items-center justify-center ${completed ? 'rounded-md bg-on-session-complete' : isNext ? 'rounded-full border-2 border-accent' : 'rounded-full border border-muted'}`}
      >
        {completed && <Check size={16} color={checkColor} aria-hidden />}
      </View>
    </Pressable>
  )
}
