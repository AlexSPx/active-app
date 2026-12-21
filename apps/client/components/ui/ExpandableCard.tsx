import { useEffect, useState, type ReactNode } from 'react'
import { Pressable, View } from 'react-native'
import Animated, {
  FadeIn,
  LinearTransition,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated'
import { ChevronRight } from './icons'
import { Divider } from './Controls'
import { useCadenceColors } from './useCadenceColors'
import { haptics } from '../../utils/haptics'

const CHEVRON_SPRING = { damping: 20, stiffness: 280, mass: 0.7 }

interface ExpandableCardProps {
  header: ReactNode
  stats?: ReactNode
  children: ReactNode
  defaultExpanded?: boolean
}

export function ExpandableCard({
  header,
  stats,
  children,
  defaultExpanded = false,
}: ExpandableCardProps) {
  const [isExpanded, setIsExpanded] = useState(defaultExpanded)
  const colors = useCadenceColors()
  const reducedMotion = useReducedMotion()
  const rotation = useSharedValue(defaultExpanded ? 90 : 0)

  useEffect(() => {
    const target = isExpanded ? 90 : 0
    rotation.value = reducedMotion ? target : withSpring(target, CHEVRON_SPRING)
  }, [isExpanded, reducedMotion, rotation])

  const chevronStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${rotation.value}deg` }],
  }))

  const handleToggle = () => {
    haptics.selection()
    setIsExpanded((prev) => !prev)
  }

  return (
    <Animated.View
      layout={reducedMotion ? undefined : LinearTransition.duration(200)}
      className="mb-field gap-field rounded-card border border-divider bg-surface p-card"
    >
      <View className="gap-field">
        {/* Header */}
        <Pressable
          onPress={handleToggle}
          accessibilityRole="button"
          accessibilityState={{ expanded: isExpanded }}
          className="flex-row items-center justify-between rounded-control active:bg-raised"
        >
          <View className="min-w-0 flex-1">{header}</View>
          <Animated.View style={chevronStyle}>
            <ChevronRight size={20} color={colors.muted} />
          </Animated.View>
        </Pressable>

        {/* Stats */}
        {stats}

        {/* Expanded Content */}
        {isExpanded && (
          <Animated.View
            entering={reducedMotion ? undefined : FadeIn.duration(180)}
            className="mt-compact gap-field"
          >
            <Divider />
            {children}
          </Animated.View>
        )}
      </View>
    </Animated.View>
  )
}
