import { ThemedHost } from './ThemedHost.ios'
import { useState } from 'react'
import { Button, InputAccessoryView, Keyboard, View } from 'react-native'
import { Picker, Stepper, Text } from '@expo/ui/swift-ui'
import { labelsHidden, pickerStyle, tag } from '@expo/ui/swift-ui/modifiers'
import { CadenceOverlay } from './CadenceOverlay'
import type { SetKeyboardAccessoryProps } from './SetKeyboardAccessory'

function DurationWheel({
  unit,
  value,
  count,
  onChange,
}: {
  unit: 'hr' | 'min' | 'sec'
  value: number
  count: number
  onChange: (next: number) => void
}) {
  return (
    <ThemedHost style={{ flex: 1, height: 216 }}>
      <Picker
        label={unit === 'hr' ? 'Hours' : unit === 'min' ? 'Minutes' : 'Seconds'}
        selection={value}
        onSelectionChange={onChange}
        modifiers={[pickerStyle('wheel'), labelsHidden()]}
      >
        {Array.from({ length: count }, (_, n) => (
          <Text key={n} modifiers={[tag(n)]}>{`${n} ${unit}`}</Text>
        ))}
        {value >= count && <Text modifiers={[tag(value)]}>{`${value} ${unit}`}</Text>}
      </Picker>
    </ThemedHost>
  )
}

export function SetKeyboardAccessory({
  id,
  field,
  value,
  focused,
  onChange,
}: SetKeyboardAccessoryProps) {
  const [draft, setDraft] = useState<number | null>(null)
  // SwiftUI's Expo stepper takes integers. Keep the fractional part of displayed loads.
  const scale = field === 'kg' || field === 'lb' ? 100 : 1
  const scaled = Math.round(value * scale)
  const valid = Number.isSafeInteger(scaled) && scaled >= 0
  return (
    <>
      <InputAccessoryView nativeID={id}>
        <View
          className="flex-row items-center justify-between bg-raised px-field"
          style={{ height: 48 }}
        >
          <View className="flex-1">
            {field === 'duration' ? (
              <View className="self-start">
                <Button
                  title="Pick time"
                  disabled={!valid}
                  onPress={() => {
                    Keyboard.dismiss()
                    setDraft(value)
                  }}
                />
              </View>
            ) : focused && valid ? (
              <ThemedHost style={{ height: 44 }} alignment="leading" ignoreSafeArea="keyboard">
                <Stepper
                  label={`${scaled / scale} ${field === 'rir' ? 'RIR' : field}`}
                  min={0}
                  max={Number.MAX_SAFE_INTEGER}
                  value={scaled}
                  step={scale}
                  onValueChange={(next) => onChange(next / scale)}
                />
              </ThemedHost>
            ) : null}
          </View>
          <Button title="Done" onPress={() => Keyboard.dismiss()} />
        </View>
      </InputAccessoryView>
      {draft !== null && (
        <CadenceOverlay
          open
          title="Interval duration"
          onOpenChange={(open) => {
            if (!open) setDraft(null)
          }}
        >
          <View className="flex-row">
            <DurationWheel
              unit="hr"
              value={Math.floor(draft / 3600)}
              count={24}
              onChange={(hours) =>
                setDraft((current) => (current === null ? null : hours * 3600 + (current % 3600)))
              }
            />
            <DurationWheel
              unit="min"
              value={Math.floor(draft / 60) % 60}
              count={60}
              onChange={(minutes) =>
                setDraft((current) =>
                  current === null
                    ? null
                    : Math.floor(current / 3600) * 3600 + minutes * 60 + (current % 60)
                )
              }
            />
            <DurationWheel
              unit="sec"
              value={draft % 60}
              count={60}
              onChange={(seconds) =>
                setDraft((current) =>
                  current === null ? null : Math.floor(current / 60) * 60 + seconds
                )
              }
            />
          </View>
          <View className="flex-row justify-between">
            <Button title="Cancel" onPress={() => setDraft(null)} />
            <Button
              title="Set time"
              onPress={() => {
                onChange(draft)
                setDraft(null)
              }}
            />
          </View>
        </CadenceOverlay>
      )}
    </>
  )
}
