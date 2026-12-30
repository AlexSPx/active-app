import { SegmentedPicker } from '../../../components/ui/SegmentedPicker'
import type { RoutineType } from '../../../types/routine'

export function PatternSelector({
  value,
  onChange,
}: {
  value: RoutineType
  onChange: (type: RoutineType) => void
}) {
  return (
    <SegmentedPicker<RoutineType>
      accessibilityLabel="Training pattern"
      value={value}
      options={[
        { value: 'SEQUENTIAL', label: 'Repeating cycle' },
        { value: 'WEEKLY_COMPLETION', label: 'Flexible week' },
      ]}
      onValueChange={onChange}
    />
  )
}
