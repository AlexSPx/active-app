import { useEffect, useState } from 'react'
import { Pressable, View } from 'react-native'
import { Button, UiText } from '../../../components/ui/Controls'
import { ChevronDown, ChevronRight } from '../../../components/ui/icons'
import { useCadenceColors } from '../../../components/ui/useCadenceColors'
import { formatSeconds, remainingSeconds, useSessionClock } from '../hooks/useSessionClock'

interface RestTimerOverlayProps {
  active: boolean
  deadlineMs: number | null
  total: number
  onExtend: () => void
  onSkip: () => void
  onFinish: () => void
  nextStepText: string
}

export function RestTimerOverlay(props: RestTimerOverlayProps) {
  return props.active && props.deadlineMs != null ? <ActiveRest {...props} /> : null
}

function ActiveRest({
  deadlineMs,
  total,
  onExtend,
  onSkip,
  onFinish,
  nextStepText,
}: RestTimerOverlayProps) {
  const [expanded, setExpanded] = useState(false)
  const colors = useCadenceColors()
  const Chevron = expanded ? ChevronDown : ChevronRight
  const remaining = remainingSeconds(deadlineMs, useSessionClock())
  useEffect(() => {
    if (remaining === 0) onFinish()
  }, [remaining, onFinish])

  if (!remaining) return null
  const formatted = formatSeconds(remaining)
  const progress = total <= 0 ? 0 : Math.max(0, Math.min(1, 1 - remaining / total))
  return (
    <View pointerEvents="box-none" className="py-compact">
      <View className="rounded-card border border-accent bg-raised px-field">
        <View className="min-h-touch flex-row items-center gap-compact">
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded }}
            accessibilityLabel={`Rest ${formatted}, ${expanded ? 'collapse' : 'expand'} controls`}
            className="min-h-touch flex-1 flex-row items-center gap-compact"
            onPress={() => setExpanded((value) => !value)}
          >
            <UiText textRole="bodyEmphasis">{formatted}</UiText>
            <View
              accessibilityRole="progressbar"
              accessibilityLabel="Rest timer progress"
              accessibilityValue={{ min: 0, max: 100, now: Math.round(progress * 100) }}
              className="h-1.5 flex-1 overflow-hidden rounded-full bg-divider"
            >
              <View
                className="h-full rounded-full bg-accent"
                style={{ width: `${progress * 100}%` }}
              />
            </View>
          </Pressable>
          {!expanded && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Extend rest timer by 15 seconds"
              className="min-h-touch min-w-touch items-center justify-center"
              onPress={onExtend}
            >
              <UiText textRole="captionEmphasis">+15s</UiText>
            </Pressable>
          )}
          {!expanded && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Skip rest timer"
              className="min-h-touch justify-center px-compact"
              onPress={onSkip}
            >
              <UiText textRole="captionEmphasis">Skip</UiText>
            </Pressable>
          )}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={expanded ? 'Collapse rest controls' : 'Expand rest controls'}
            accessibilityState={{ expanded }}
            className="min-h-touch justify-center"
            onPress={() => setExpanded((value) => !value)}
          >
            <Chevron size={22} color={colors.accent} aria-hidden />
          </Pressable>
        </View>
        {expanded && (
          <View className="gap-compact pb-card">
            <View className="flex-row gap-compact">
              <Button
                variant="surface"
                shape="control"
                className="flex-1"
                onPress={onSkip}
                accessibilityLabel="Skip rest timer"
              >
                Skip
              </Button>
              <Button
                variant="primary"
                shape="control"
                className="flex-1"
                onPress={onExtend}
                accessibilityLabel="Extend rest timer by 15 seconds"
              >
                +15s
              </Button>
            </View>
            <UiText textRole="caption" className="text-center">
              {nextStepText}
            </UiText>
          </View>
        )}
      </View>
    </View>
  )
}
