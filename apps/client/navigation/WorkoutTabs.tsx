import { SegmentedSelection } from '../components/ui/Controls'

export type WorkoutTabsProps = {
  current: 'Workouts' | 'Routines'
  onSelect: (tab: WorkoutTabsProps['current']) => void
}

export function WorkoutTabs({ current, onSelect }: WorkoutTabsProps) {
  return (
    <SegmentedSelection
      accessibilityLabel="Workout library"
      options={[
        { value: 'Workouts', label: 'Workouts' },
        { value: 'Routines', label: 'Routines' },
      ]}
      value={current}
      onValueChange={onSelect}
    />
  )
}
