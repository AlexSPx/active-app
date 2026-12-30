import { ThemedHost } from './ThemedHost.ios'
import { Picker, Text } from '@expo/ui/swift-ui'
import { pickerStyle, tag } from '@expo/ui/swift-ui/modifiers'

export function SegmentedPicker<T extends string>({
  accessibilityLabel,
  value,
  options,
  onValueChange,
}: {
  accessibilityLabel: string
  value: T
  options: readonly { label: string; value: T }[]
  onValueChange: (value: T) => void
}) {
  return (
    <ThemedHost matchContents={{ vertical: true }}>
      <Picker<T>
        label={accessibilityLabel}
        selection={value}
        onSelectionChange={(next) => {
          if (next !== value) onValueChange(next)
        }}
        modifiers={[pickerStyle('segmented')]}
      >
        {options.map((option) => (
          <Text key={option.value} modifiers={[tag(option.value)]}>
            {option.label}
          </Text>
        ))}
      </Picker>
    </ThemedHost>
  )
}
