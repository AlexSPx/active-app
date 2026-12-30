import { Section, Text, Toggle } from '@expo/ui/swift-ui'
import { SettingsForm } from '../../components/settings/SettingsForm.ios'
import { useSettingsStore } from '../../features/settings'

export default function WorkoutLoggingSettingsScreen() {
  const showRir = useSettingsStore((state) => state.showRir)
  const setShowRir = useSettingsStore((state) => state.setShowRir)
  return (
    <SettingsForm title="Workout logging">
      <Section footer={<Text>Show an RIR field for each strength set.</Text>}>
        <Toggle label="Reps in reserve (RIR)" isOn={showRir} onIsOnChange={setShowRir} />
      </Section>
    </SettingsForm>
  )
}
