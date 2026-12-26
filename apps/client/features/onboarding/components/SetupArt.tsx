import { useWindowDimensions, View } from 'react-native'
import Animated, { ZoomInRotate, useReducedMotion } from 'react-native-reanimated'
import Svg, { Path } from 'react-native-svg'
import { Bell, CalendarCheck, Dumbbell, ShieldCheck } from '../../../components/ui/icons'
import { useCadenceColors } from '../../../components/ui/useCadenceColors'

const icons = {
  agreement: ShieldCheck,
  workout: Dumbbell,
  routine: CalendarCheck,
  notifications: Bell,
}

export function SetupArt({ kind }: { kind: keyof typeof icons }) {
  const colors = useCadenceColors()
  const reduced = useReducedMotion()
  const Icon = icons[kind]
  const compact = useWindowDimensions().height < 720
  const height = compact ? 84 : 132
  return (
    <View aria-hidden style={{ height }} className="items-center justify-center">
      <Svg
        width={(height * 4) / 3}
        height={height}
        viewBox="0 0 240 180"
        style={{ position: 'absolute' }}
      >
        <Path
          fill={colors.featured}
          d="M120 15Q153-8 168 26Q210 20 201 62Q237 89 203 112Q212 153 170 150Q152 189 120 165Q87 189 70 150Q28 154 37 112Q3 89 39 62Q30 20 72 26Q87-8 120 15Z"
        />
        <Path
          fill={colors.accent}
          d="M37 18Q38 39 58 40Q38 41 37 62Q36 41 16 40Q36 39 37 18M202 116Q203 135 222 136Q203 137 202 156Q201 137 182 136Q201 135 202 116"
        />
      </Svg>
      <Animated.View
        key={kind}
        entering={reduced ? undefined : ZoomInRotate.springify().damping(16).stiffness(170)}
      >
        <View style={{ transform: [{ rotate: kind === 'workout' ? '16deg' : '-10deg' }] }}>
          <Icon size={compact ? 46 : 74} strokeWidth={2.25} color={colors.onFeatured} />
        </View>
      </Animated.View>
    </View>
  )
}
