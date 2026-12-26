import { Pressable, View } from 'react-native'
import { UiText } from '../components/ui/Controls'
import { CalendarDays, Dumbbell } from '../components/ui/icons'
import { useCadenceColors } from '../components/ui/useCadenceColors'
import { haptics } from '../utils/haptics'

export type WorkoutTabsProps = {
  current: 'Workouts' | 'Routines'
  onSelect: (tab: WorkoutTabsProps['current']) => void
}

const TABS = [
  { id: 'Workouts', Icon: Dumbbell },
  { id: 'Routines', Icon: CalendarDays },
] as const

export function WorkoutTabs({ current, onSelect }: WorkoutTabsProps) {
  const colors = useCadenceColors()

  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel="Workout library"
      className="flex-row rounded-full bg-surface p-1"
    >
      {TABS.map(({ id: tab, Icon }) => {
        const selected = tab === current
        const color = selected ? colors.onSecondaryContainer : colors.muted
        return (
          <Pressable
            key={tab}
            accessibilityLabel={tab}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            className={`min-h-touch flex-1 flex-row items-center justify-center gap-2 rounded-full px-3 active:opacity-80 ${selected ? 'bg-secondary-container' : ''}`}
            onPress={() => {
              if (!selected) {
                haptics.selection()
                onSelect(tab)
              }
            }}
          >
            <Icon size={16} color={color} aria-hidden />
            <UiText textRole={selected ? 'bodyEmphasis' : 'bodyMuted'} style={{ color }}>
              {tab}
            </UiText>
          </Pressable>
        )
      })}
    </View>
  )
}
