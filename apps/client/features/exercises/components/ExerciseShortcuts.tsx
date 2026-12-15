import { SegmentedSelection } from '../../../components/ui/Controls'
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
    <SegmentedSelection<ExerciseScope>
      accessibilityLabel="Exercise shortcuts"
      value={value}
      options={[
        { value: 'All', label: 'All' },
        { value: 'Recent', label: 'Recent' },
        { value: 'Favorites', label: 'Favorites' },
      ]}
      onValueChange={onChange}
    />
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
