import { Picker, Section, Text, Toggle } from '@expo/ui/swift-ui'
import { disabled, pickerStyle, tag } from '@expo/ui/swift-ui/modifiers'
import { SettingsForm } from '../../components/settings/SettingsForm.ios'
import { useSettingsStore } from '../../features/settings'

const units = Array.from({ length: 60 }, (_, index) => index)
const presets = [30, 60, 90, 120]

export default function RestTimerSettingsScreen() {
  const {
    restTimerEnabled,
    restTimerDefaultSeconds: duration,
    setRestTimerEnabled,
    setRestTimerDefaultSeconds: save,
  } = useSettingsStore()
  const minutes = Math.floor(duration / 60)
  const seconds = duration % 60
  return (
    <SettingsForm title="Rest timer">
      <Section footer={<Text>Show the countdown when you finish a set.</Text>}>
        <Toggle
          label="Start after each set"
          isOn={restTimerEnabled}
          onIsOnChange={setRestTimerEnabled}
        />
      </Section>
      <Section
        title="Default duration"
        modifiers={[disabled(!restTimerEnabled)]}
        footer={
          <Text>
            {restTimerEnabled
              ? 'Changes apply automatically.'
              : 'Timer off. Your duration is kept.'}
          </Text>
        }
      >
        <Picker<number>
          label="Minutes"
          selection={minutes}
          onSelectionChange={(m) => save(Math.max(1, m * 60 + seconds))}
        >
          {units.map((n) => (
            <Text key={n} modifiers={[tag(n)]}>
              {String(n)}
            </Text>
          ))}
        </Picker>
        <Picker<number>
          label="Seconds"
          selection={seconds}
          onSelectionChange={(s) => save(minutes * 60 + s)}
        >
          {units.slice(minutes === 0 ? 1 : 0).map((n) => (
            <Text key={n} modifiers={[tag(n)]}>
              {String(n)}
            </Text>
          ))}
        </Picker>
        <Picker<number>
          label="Presets"
          selection={presets.includes(duration) ? duration : -1}
          onSelectionChange={(n) => {
            if (n > 0) save(n)
          }}
          modifiers={[pickerStyle('menu')]}
        >
          {!presets.includes(duration) && <Text modifiers={[tag(-1)]}>Custom</Text>}
          {presets.map((n) => (
            <Text
              key={n}
              modifiers={[tag(n)]}
            >{`${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`}</Text>
          ))}
        </Picker>
      </Section>
    </SettingsForm>
  )
}
