import { BottomTabBar, type BottomTabBarProps } from 'expo-router/js-tabs'
import { useEffect, useState } from 'react'
import { I18nManager, View } from 'react-native'
import Animated, {
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated'
import { useResolveClassNames } from 'uniwind'

const INDICATOR_WIDTH = 56

export function AnimatedTabBar(props: BottomTabBarProps) {
  const [width, setWidth] = useState(0)
  const surfaceStyles = useResolveClassNames('bg-surface')
  const selectedStyles = useResolveClassNames('bg-accent-container')
  const selectedIndex = useSharedValue(props.state.index)
  const routeCount = props.state.routes.length
  const tabWidth = width / routeCount
  const indicatorWidth = Math.min(INDICATOR_WIDTH, tabWidth)
  const isRTL = I18nManager.isRTL

  useEffect(() => {
    selectedIndex.value = withSpring(props.state.index, {
      stiffness: 420,
      damping: 32,
      reduceMotion: ReduceMotion.System,
    })
  }, [props.state.index, selectedIndex])

  const highlightStyle = useAnimatedStyle(() => ({
    transform: [
      {
        translateX: (isRTL ? -selectedIndex.value : selectedIndex.value) * tabWidth,
      },
    ],
  }))

  return (
    <View
      style={{
        ...surfaceStyles,
        borderRadius: 999,
        boxShadow: '0px 3px 12px rgba(32, 22, 38, 0.20)',
      }}
    >
      <View
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        style={{ borderRadius: 999, overflow: 'hidden' }}
      >
        {width > 0 && (
          <Animated.View
            pointerEvents="none"
            accessible={false}
            style={[
              {
                position: 'absolute',
                start: (tabWidth - indicatorWidth) / 2,
                top: 6,
                width: indicatorWidth,
                height: 32,
                borderRadius: 16,
              },
              selectedStyles,
              highlightStyle,
            ]}
          />
        )}
        <BottomTabBar {...props} />
      </View>
    </View>
  )
}
