import { memo, useEffect, useState } from 'react'
import { Timer } from '../../../components/ui/icons'
import { View } from 'react-native'
import { useCadenceColors } from '../../../components/ui/useCadenceColors'
import { UiText } from '../../../components/ui/Controls'

interface WorkoutSessionHeaderProps {
  startTime: string | null
}

function formatElapsedTime(startTimestamp: number | null, now: number) {
  const elapsed = startTimestamp == null ? 0 : Math.max(0, now - startTimestamp)
  const minutes = Math.floor(elapsed / 60_000)
  const seconds = Math.floor((elapsed % 60_000) / 1000)
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}

export const WorkoutSessionHeader = memo(function WorkoutSessionHeader({
  startTime,
}: WorkoutSessionHeaderProps) {
  const { muted } = useCadenceColors()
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
      <Timer color={muted} size={15} aria-hidden />
      <UiText textRole="rowSummary" style={{ fontVariant: ['tabular-nums'] }}>
        {duration}
      </UiText>
    </View>
  )
})
