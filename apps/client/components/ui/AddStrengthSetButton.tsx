import { ActionMenu } from './ActionMenu'

export function AddStrengthSetButton({
  exerciseName,
  compact,
  onAddSet,
  onAddAmrapSet,
  onAddDropSet,
}: {
  exerciseName: string
  compact?: boolean
  onAddSet: (setType?: 'warmup') => void
  onAddAmrapSet?: () => void
  onAddDropSet?: () => void
}) {
  return (
    <ActionMenu
      label={`Choose set type for ${exerciseName}`}
      compact={compact}
      primaryAction={{
        label: '+ Add set',
        accessibilityLabel: `Add set to ${exerciseName}`,
        onPress: () => onAddSet(),
      }}
      actions={[
        { label: 'Working set', onPress: () => onAddSet() },
        { label: 'Warm-up set', onPress: () => onAddSet('warmup') },
        ...(onAddAmrapSet ? [{ label: 'AMRAP set', onPress: onAddAmrapSet }] : []),
        ...(onAddDropSet ? [{ label: 'Drop set', onPress: onAddDropSet }] : []),
      ]}
    />
  )
}
