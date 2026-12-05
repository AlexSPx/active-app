import { Switch, View } from 'react-native'
import { SettingsPage } from '../../components/settings/SettingsPage'
import { Surface, UiText } from '../../components/ui/Controls'
import { useSettingsStore } from '../../features/settings'

export default function WorkoutLoggingSettingsScreen() {
  const showRir = useSettingsStore((state) => state.showRir)
  const setShowRir = useSettingsStore((state) => state.setShowRir)

  return (
    <SettingsPage title="Workout logging">
      <Surface>
        <View className="flex-row items-center justify-between gap-field">
          <View className="flex-1 gap-compact">
            <UiText textRole="bodyEmphasis">Reps in reserve (RIR)</UiText>
            <UiText textRole="caption">Show an RIR field for each strength set.</UiText>
          </View>
          <Switch
            accessibilityLabel="Reps in reserve (RIR)"
            accessibilityState={{ checked: showRir }}
            thumbColorClassName="accent-surface"
            trackColorOnClassName="accent-accent"
            trackColorOffClassName="accent-raised"
            ios_backgroundColorClassName="accent-raised"
            value={showRir}
            onValueChange={setShowRir}
          />
        </View>
      </Surface>
    </SettingsPage>
  )
}
