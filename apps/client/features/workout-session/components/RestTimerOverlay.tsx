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
import { UiText } from '../../../components/ui/Controls'
import { ChevronDown, Timer } from '../../../components/ui/icons'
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
      <View className="rounded-card bg-secondary-container px-field">
        <View className="min-h-touch flex-row items-center gap-compact">
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded }}
            accessibilityLabel={`Rest ${formatted}, ${expanded ? 'collapse' : 'expand'} controls`}
            className="min-h-touch flex-1 flex-row flex-wrap items-center gap-compact"
            onPress={handleToggleExpanded}
          >
            <Timer size={17} color={colors.onSecondaryContainer} aria-hidden />
            <UiText textRole="captionOnSecondary">Rest</UiText>
            <UiText
              textRole="bodyEmphasis"
              style={{
                color: colors.onSecondaryContainer,
                fontSize: 21,
                fontVariant: ['tabular-nums'],
              }}
            >
              {formatted}
            </UiText>
            <View style={{ transform: [{ rotate: expanded ? '0deg' : '180deg' }] }} aria-hidden>
              <ChevronDown size={16} color={colors.onSecondaryContainer} />
            </View>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Extend rest timer by 15 seconds"
            className="min-h-touch min-w-touch items-center justify-center"
            onPress={handleExtend}
          >
            <UiText textRole="captionOnSecondary">+15s</UiText>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Skip rest timer"
            className="min-h-touch min-w-touch items-center justify-center"
            onPress={handleSkip}
          >
            <UiText textRole="captionOnSecondary">Skip</UiText>
          </Pressable>
        </View>
        {expanded && (
          <Animated.View
            className="gap-compact pb-card"
            entering={reducedMotion ? undefined : FadeIn.duration(150)}
            exiting={reducedMotion ? undefined : FadeOut.duration(120)}
          >
            <View
              accessibilityRole="progressbar"
              accessibilityLabel="Rest timer progress"
              accessibilityValue={{ min: 0, max: 100, now: Math.round(progress * 100) }}
              className="h-1.5 w-full overflow-hidden rounded-full bg-divider"
            >
              <Animated.View
                className="h-full w-full rounded-full bg-accent"
                style={[{ transformOrigin: 'left' }, progressBarStyle]}
              />
            </View>
            <UiText textRole="captionOnSecondary">{nextStepText}</UiText>
          </Animated.View>
        )}
      </View>
    </Animated.View>
  )
}
