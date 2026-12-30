import { GlassView, type GlassColorScheme } from 'expo-glass-effect'
import { BottomTabBar, type BottomTabBarProps } from 'expo-router/js-tabs'
import { useEffect, useRef } from 'react'
import { View } from 'react-native'
import { haptics } from '../utils/haptics'
import { dockShadow, useDockLayout } from './useDockLayout'

export type AnimatedTabBarProps = BottomTabBarProps & {
  glassScheme?: GlassColorScheme
  onOpenCoach?: () => void
}

export function AnimatedTabBar({
  glassScheme,
  onOpenCoach: _onOpenCoach,
  ...props
}: AnimatedTabBarProps) {
  const { labelGap, height } = useDockLayout()
  const previousIndexRef = useRef(props.state.index)
  useEffect(() => {
    if (previousIndexRef.current !== props.state.index) {
      previousIndexRef.current = props.state.index
      haptics.selection()
    }
  }, [props.state.index])

  const descriptors = { ...props.descriptors }
  props.state.routes.forEach(({ key }, index) => {
    const descriptor = descriptors[key]
    const selected = index === props.state.index
    descriptors[key] = {
      ...descriptor,
      options: {
        ...descriptor.options,
        // Expo Router reads tabBarShowLabel from the focused route for the entire bar.
        tabBarLabel: selected ? descriptor.options.tabBarLabel : () => null,
        tabBarItemStyle: selected
          ? { flex: 0, flexBasis: 'auto', flexShrink: 1, maxWidth: '52%' }
          : { flex: 1 },
        tabBarLabelStyle: [
          descriptor.options.tabBarLabelStyle,
          { marginStart: labelGap, marginEnd: 0, flexShrink: 1 },
        ],
      },
    }
  })

  const tabs = <BottomTabBar {...props} descriptors={descriptors} />
  return glassScheme ? (
    <GlassView colorScheme={glassScheme} style={{ borderRadius: height / 2 }}>
      {tabs}
    </GlassView>
  ) : (
    <View className="rounded-full bg-navigation" style={dockShadow}>
      {tabs}
    </View>
  )
}
