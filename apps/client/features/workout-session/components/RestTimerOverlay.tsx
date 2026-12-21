import { useEffect, useState } from 'react'
import { Pressable, View } from 'react-native'
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  FadeOut,
  FadeOutDown,
  LinearTransition,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import { Button, UiText } from '../../../components/ui/Controls'
import { ChevronDown, ChevronRight } from '../../../components/ui/icons'
import { useCadenceColors } from '../../../components/ui/useCadenceColors'
import { haptics } from '../../../utils/haptics'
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
  const reducedMotion = useReducedMotion()
  const Chevron = expanded ? ChevronDown : ChevronRight
  const now = useSessionClock()
  const remaining = remainingSeconds(deadlineMs, now)
  const progress = total <= 0 ? 0 : Math.max(0, Math.min(1, 1 - remaining / total))
  const progressValue = useSharedValue(progress)

  useEffect(() => {
    if (remaining === 0) onFinish()
  }, [remaining, onFinish])

  useEffect(() => {
    if (deadlineMs == null || total <= 0) {
      progressValue.value = 0
      return
    }
    const remainingMs = Math.max(0, deadlineMs - Date.now())
    const totalMs = total * 1000
    const currentProgress = Math.max(0, Math.min(1, 1 - remainingMs / totalMs))
    progressValue.value = currentProgress
    if (reducedMotion || remainingMs <= 0) {
      if (remainingMs <= 0) progressValue.value = 1
      return
    }
    progressValue.value = withTiming(1, {
      duration: remainingMs,
      easing: Easing.linear,
    })
  }, [deadlineMs, total, reducedMotion, progressValue])

  useEffect(() => {
    if (reducedMotion) {
      progressValue.value = progress
    }
  }, [progress, reducedMotion, progressValue])

  const progressBarStyle = useAnimatedStyle(() => ({
    transform: [{ scaleX: progressValue.value }],
  }))

  const handleToggleExpanded = () => {
    haptics.selection()
    setExpanded((value) => !value)
  }

  const handleExtend = () => {
    haptics.light()
    onExtend()
  }

  const handleSkip = () => {
    haptics.light()
    onSkip()
  }

  if (!remaining) return null
  const formatted = formatSeconds(remaining)

  return (
    <Animated.View
      pointerEvents="box-none"
      className="py-compact"
      entering={reducedMotion ? undefined : FadeInDown.duration(200)}
      exiting={reducedMotion ? undefined : FadeOutDown.duration(160)}
      layout={reducedMotion ? undefined : LinearTransition.duration(180)}
    >
      <View className="rounded-card border border-accent bg-raised px-field">
        <View className="min-h-touch flex-row items-center gap-compact">
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded }}
            accessibilityLabel={`Rest ${formatted}, ${expanded ? 'collapse' : 'expand'} controls`}
            className="min-h-touch flex-1 flex-row items-center gap-compact"
            onPress={handleToggleExpanded}
          >
            <UiText textRole="bodyEmphasis" style={{ fontVariant: ['tabular-nums'] }}>
              {formatted}
            </UiText>
            <View
              accessibilityRole="progressbar"
              accessibilityLabel="Rest timer progress"
              accessibilityValue={{ min: 0, max: 100, now: Math.round(progress * 100) }}
              className="h-1.5 flex-1 overflow-hidden rounded-full bg-divider"
            >
              <Animated.View
                className="h-full w-full rounded-full bg-accent"
                style={[{ transformOrigin: 'left' }, progressBarStyle]}
              />
            </View>
          </Pressable>
          {!expanded && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Extend rest timer by 15 seconds"
              className="min-h-touch min-w-touch items-center justify-center"
              onPress={handleExtend}
            >
              <UiText textRole="captionEmphasis">+15s</UiText>
            </Pressable>
          )}
          {!expanded && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Skip rest timer"
              className="min-h-touch justify-center px-compact"
              onPress={handleSkip}
            >
              <UiText textRole="captionEmphasis">Skip</UiText>
            </Pressable>
          )}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={expanded ? 'Collapse rest controls' : 'Expand rest controls'}
            accessibilityState={{ expanded }}
            className="min-h-touch justify-center"
            onPress={handleToggleExpanded}
          >
            <Chevron size={22} color={colors.accent} aria-hidden />
          </Pressable>
        </View>
        {expanded && (
          <Animated.View
            className="gap-compact pb-card"
            entering={reducedMotion ? undefined : FadeIn.duration(150)}
            exiting={reducedMotion ? undefined : FadeOut.duration(120)}
          >
            <View className="flex-row gap-compact">
              <Button
                variant="surface"
                shape="control"
                className="flex-1"
                onPress={handleSkip}
                accessibilityLabel="Skip rest timer"
              >
                Skip
              </Button>
              <Button
                variant="primary"
                shape="control"
                className="flex-1"
                onPress={handleExtend}
                accessibilityLabel="Extend rest timer by 15 seconds"
              >
                +15s
              </Button>
            </View>
            <UiText textRole="caption" className="text-center">
              {nextStepText}
            </UiText>
          </Animated.View>
        )}
      </View>
    </Animated.View>
  )
}
