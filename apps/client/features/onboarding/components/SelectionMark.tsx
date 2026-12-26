import { View } from 'react-native'
import { Check } from '../../../components/ui/icons'
import { useCadenceColors } from '../../../components/ui/useCadenceColors'

export function SelectionMark({ checked, radio }: { checked: boolean; radio?: boolean }) {
  const { accent, muted, onAccent } = useCadenceColors()
  return (
    <View className="h-12 w-12 items-center justify-center">
      <View
        style={{
          width: 21,
          height: 21,
          borderRadius: radio ? 11 : 5,
          borderWidth: 2,
          borderColor: checked ? accent : muted,
          backgroundColor: checked && !radio ? accent : undefined,
        }}
        className="items-center justify-center"
      >
        {checked &&
          (radio ? (
            <View className="h-3 w-3 rounded-full bg-accent" />
          ) : (
            <Check size={16} color={onAccent} />
          ))}
      </View>
    </View>
  )
}
