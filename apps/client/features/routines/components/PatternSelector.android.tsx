import {
  Host,
  SegmentedButton,
  SingleChoiceSegmentedButtonRow,
  Text,
} from '@expo/ui/jetpack-compose'
import { fillMaxWidth } from '@expo/ui/jetpack-compose/modifiers'
import { useCadenceColors } from '../../../components/ui/useCadenceColors'
import type { RoutineType } from '../../../types/routine'

export function PatternSelector({
  value,
  onChange,
}: {
  value: RoutineType
  onChange: (type: RoutineType) => void
}) {
  const colors = useCadenceColors()
  return (
    <Host matchContents={{ vertical: true }} ignoreSafeAreaKeyboardInsets>
      <SingleChoiceSegmentedButtonRow modifiers={[fillMaxWidth()]}>
        {(['SEQUENTIAL', 'WEEKLY_COMPLETION'] as const).map((type) => (
          <SegmentedButton
            key={type}
            selected={type === value}
            onClick={() => onChange(type)}
            colors={{
              activeContainerColor: colors.accent,
              activeContentColor: colors.onAccent,
              inactiveContainerColor: colors.background,
              inactiveContentColor: colors.foreground,
              inactiveBorderColor: colors.divider,
              activeBorderColor: colors.accent,
            }}
          >
            <SegmentedButton.Label>
              <Text style={{ typography: 'labelLarge' }}>
                {type === 'SEQUENTIAL' ? 'Repeating cycle' : 'Flexible week'}
              </Text>
            </SegmentedButton.Label>
          </SegmentedButton>
        ))}
      </SingleChoiceSegmentedButtonRow>
    </Host>
  )
}
