import { SegmentedPicker } from '../components/ui/SegmentedPicker'
import type { WorkoutTabsProps } from './WorkoutTabs'

const destinations = [
  { label: 'Workouts', value: 'Workouts' },
  { label: 'Routines', value: 'Routines' },
] as const

export function WorkoutTabs({ current, onSelect }: WorkoutTabsProps) {
  return (
    <SegmentedPicker
      accessibilityLabel="Workout library"
      value={current}
      options={destinations}
      onValueChange={onSelect}
    />
  )
}
