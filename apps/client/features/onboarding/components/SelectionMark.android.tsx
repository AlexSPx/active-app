import { Checkbox, Host, RadioButton } from '@expo/ui/jetpack-compose'
import { useCadenceColors } from '../../../components/ui/useCadenceColors'

export function SelectionMark({ checked, radio }: { checked: boolean; radio?: boolean }) {
  const { accent, muted, onAccent } = useCadenceColors()
  return (
    <Host style={{ width: 48, height: 48 }} pointerEvents="none" ignoreSafeAreaKeyboardInsets>
      {radio ? (
        <RadioButton
          selected={checked}
          colors={{ selectedColor: accent, unselectedColor: muted }}
        />
      ) : (
        <Checkbox
          value={checked}
          colors={{ checkedColor: accent, uncheckedColor: muted, checkmarkColor: onAccent }}
        />
      )}
    </Host>
  )
}
