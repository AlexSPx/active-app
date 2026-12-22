import {
  Host,
  SegmentedButton,
  SingleChoiceSegmentedButtonRow,
  Text,
} from '@expo/ui/jetpack-compose'
import { useResolveClassNames } from 'uniwind'
import { useCadenceColors } from '../components/ui/useCadenceColors'
import { haptics } from '../utils/haptics'
import type { WorkoutTabsProps } from './WorkoutTabs'

export function WorkoutTabs({ current, onSelect }: WorkoutTabsProps) {
  const colors = useCadenceColors()
  const selected = useResolveClassNames('bg-secondary-container')
  return (
    <Host matchContents={{ vertical: true }} ignoreSafeAreaKeyboardInsets>
      <SingleChoiceSegmentedButtonRow>
        {(['Workouts', 'Routines'] as const).map((tab) => (
          <SegmentedButton
            key={tab}
            selected={current === tab}
            colors={{
              activeContainerColor: selected.backgroundColor,
              activeContentColor: colors.onSecondaryContainer,
              activeBorderColor: colors.divider,
              inactiveBorderColor: colors.divider,
              inactiveContainerColor: colors.background,
              inactiveContentColor: colors.foreground,
            }}
            onClick={() => {
              if (current === tab) return
              haptics.selection()
              onSelect(tab)
            }}
          >
            <SegmentedButton.Label>
              <Text style={{ typography: 'labelLarge' }}>{tab}</Text>
            </SegmentedButton.Label>
          </SegmentedButton>
        ))}
      </SingleChoiceSegmentedButtonRow>
    </Host>
  )
}
