import { DockBackdrop, type DockBackdropProps } from './DockBackdrop'
import Animated, { useAnimatedStyle, useReducedMotion, withTiming } from 'react-native-reanimated'
import { useCadenceColors } from '../components/ui/useCadenceColors'
import { BottomTabBar, type BottomTabBarProps } from 'expo-router/js-tabs'
import { useEffect, useRef } from 'react'
import { Platform, View } from 'react-native'
import { haptics } from '../utils/haptics'
import { dockShadow, useDockLayout } from './useDockLayout'

export type AnimatedTabBarProps = BottomTabBarProps & {
  glassScheme?: DockBackdropProps['scheme']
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

  if (Platform.OS === 'ios') {
    return (
      <View
        className={glassScheme ? undefined : 'bg-navigation'}
        style={{ borderRadius: height / 2, ...(!glassScheme && dockShadow) }}
      >
        {glassScheme && <DockBackdrop scheme={glassScheme} radius={height / 2} />}
        <SelectionPill index={props.state.index} count={props.state.routes.length} />
        <BottomTabBar {...props} />
      </View>
    )
  }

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

  return (
    <View className="rounded-full bg-navigation" style={dockShadow}>
      <BottomTabBar {...props} descriptors={descriptors} />
    </View>
  )
}

function SelectionPill({ index, count }: { index: number; count: number }) {
  const colors = useCadenceColors()
  const reducedMotion = useReducedMotion()
  const position = useAnimatedStyle(() => {
    const start = `${(index * 100) / count}%` as const
    return { start: reducedMotion ? start : withTiming(start, { duration: 210 }) }
  })
  return (
    <View
      pointerEvents="none"
      style={{ position: 'absolute', top: 4, bottom: 4, left: 4, right: 4 }}
    >
      <Animated.View
        style={[
          {
            position: 'absolute',
            top: 0,
            bottom: 0,
            width: `${100 / count}%`,
            borderRadius: 999,
            backgroundColor: `${colors.foreground}14`,
          },
          position,
        ]}
      />
    </View>
  )
}
