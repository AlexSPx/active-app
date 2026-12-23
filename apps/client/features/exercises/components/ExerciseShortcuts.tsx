import { View } from 'react-native'
import { haptics } from '../../../utils/haptics'
import { Button, UiText } from '../../../components/ui/Controls'
import type { ApiExercise } from '../../../types/api'

export type ExerciseScope = 'All' | 'Recent' | 'Favorites'

export function ExerciseShortcuts({
  value,
  onChange,
}: {
  value: ExerciseScope
  onChange: (value: ExerciseScope) => void
}) {
  return (
    <View
      className="flex-row flex-wrap items-center gap-1"
      accessibilityRole="radiogroup"
      accessibilityLabel="Exercise shortcuts"
    >
      {(['All', 'Recent', 'Favorites'] as const).map((option) => (
        <Button
          key={option}
          variant="ghost"
          density="none"
          accessibilityRole="radio"
          accessibilityState={{ checked: value === option }}
          accessibilityLabel={option}
          onPress={() => {
            if (option !== value) {
              haptics.selection()
              onChange(option)
            }
          }}
        >
          <View
            className={`min-h-8 min-w-touch items-center justify-center rounded-[9px] border px-2 ${value === option ? 'border-transparent bg-raised' : 'border-divider'}`}
          >
            <UiText textRole={value === option ? 'captionEmphasis' : 'caption'}>{option}</UiText>
          </View>
        </Button>
      ))}
    </View>
  )
}

export function scopedExercises(
  items: ApiExercise[],
  scope: ExerciseScope,
  recent: string[],
  favorites: string[],
  searching: boolean
) {
  if (scope === 'All') return items
  const ids = scope === 'Recent' ? recent : favorites
  const selected = items.filter((item) => ids.includes(item.id))
  if (scope === 'Recent' && !searching)
    selected.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id))
  return selected
}
