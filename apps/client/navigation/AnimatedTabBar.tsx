import { BottomTabBar, type BottomTabBarProps } from 'expo-router/js-tabs'
import { useEffect, useRef, useState } from 'react'
import { I18nManager, View } from 'react-native'
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated'
import { useResolveClassNames } from 'uniwind'
import { haptics } from '../utils/haptics'

const TAB_BAR_INSET = 8
const TAB_PILL_SPRING = { damping: 22, stiffness: 260, mass: 0.7 }

export type AnimatedTabBarProps = BottomTabBarProps & { onOpenCoach?: () => void }

export function AnimatedTabBar({ onOpenCoach: _onOpenCoach, ...props }: AnimatedTabBarProps) {
  const [layout, setLayout] = useState({ width: 0, height: 72 })
  const surfaceStyles = useResolveClassNames('bg-navigation')
  const selectedStyles = useResolveClassNames('bg-secondary-container')
  const reducedMotion = useReducedMotion()
  const selectedIndex = useSharedValue(props.state.index)
  const previousIndexRef = useRef(props.state.index)
  const routeCount = props.state.routes.length
  const tabWidth = (layout.width - TAB_BAR_INSET * 2) / routeCount
  const isRTL = I18nManager.isRTL

  useEffect(() => {
    if (previousIndexRef.current !== props.state.index) {
      previousIndexRef.current = props.state.index
      haptics.selection()
    }
    selectedIndex.value = reducedMotion
      ? props.state.index
      : withSpring(props.state.index, TAB_PILL_SPRING)
  }, [props.state.index, reducedMotion, selectedIndex])

  const highlightStyle = useAnimatedStyle(() => ({
    transform: [
      {
        translateX: (isRTL ? -selectedIndex.value : selectedIndex.value) * tabWidth,
      },
    ],
  }))

  return (
    <View
      onLayout={(event) => setLayout(event.nativeEvent.layout)}
      style={{
        borderRadius: layout.height / 2,
        paddingHorizontal: TAB_BAR_INSET,
        ...surfaceStyles,
        overflow: 'hidden',
      }}
    >
      {layout.width > 0 && (
        <Animated.View
          pointerEvents="none"
          accessible={false}
          style={[
            {
              position: 'absolute',
              start: TAB_BAR_INSET,
              top: TAB_BAR_INSET,
              bottom: TAB_BAR_INSET,
              width: tabWidth,
              borderRadius: Math.max(0, layout.height / 2 - TAB_BAR_INSET),
            },
            selectedStyles,
            highlightStyle,
          ]}
        />
      )}
      <BottomTabBar {...props} />
    </View>
  )
}
