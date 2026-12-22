import { memo, useEffect, useState } from 'react'
import { Timer } from '../../../components/ui/icons'
import { View } from 'react-native'
import { useSettingsStore } from '../../settings/stores/settingsStore'
import { Button, UiText } from '../../../components/ui/Controls'

interface WorkoutSessionHeaderProps {
  startTime: string | null
}

function formatElapsedTime(startTimestamp: number | null, now: number) {
  const elapsed = startTimestamp == null ? 0 : Math.max(0, now - startTimestamp)
  const minutes = Math.floor(elapsed / 60_000)
  const seconds = Math.floor((elapsed % 60_000) / 1000)
  return `${minutes}:${String(seconds).padStart(2, '0')}`
}

export const WorkoutSessionHeader = memo(function WorkoutSessionHeader({
  startTime,
}: WorkoutSessionHeaderProps) {
  const showRir = useSettingsStore((s) => s.showRir)
  const setShowRir = useSettingsStore((s) => s.setShowRir)
  const startTimestamp = startTime ? Date.parse(startTime) : null
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    setNow(Date.now())
    if (startTimestamp == null || !Number.isFinite(startTimestamp)) return

    const interval = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(interval)
  }, [startTimestamp])

  const duration = formatElapsedTime(
    startTimestamp != null && Number.isFinite(startTimestamp) ? startTimestamp : null,
    now
  )

  return (
    <View className="flex-row items-center gap-compact">
      <Timer size={15} aria-hidden />
      <UiText textRole="rowSummary" style={{ fontVariant: ['tabular-nums'] }}>
        {duration}
      </UiText>
      <Button
        variant={showRir ? 'selected' : 'ghost'}
        density="compact"
        accessibilityRole="switch"
        accessibilityLabel="Show reps in reserve"
        accessibilityState={{ checked: showRir }}
        onPress={() => setShowRir(!showRir)}
      >
        <UiText textRole={showRir ? 'captionOnSecondary' : 'captionEmphasis'}>RIR</UiText>
      </Button>
    </View>
  )
})
