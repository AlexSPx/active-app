import Svg, { G, Path, Rect } from 'react-native-svg'
import { useCadenceColors } from '../../../components/ui/useCadenceColors'

const outline =
  Array.from({ length: 360 }, (_, i) => {
    const a = (i * Math.PI) / 180
    const r = 52 + 4 * Math.cos(12 * a)
    return `${i ? 'L' : 'M'}${(60 + r * Math.cos(a)).toFixed(1)} ${(60 + r * Math.sin(a)).toFixed(1)}`
  }).join('') + 'Z'

export function WorkoutEmblem({ size, top = 15 }: { size: number; top?: number }) {
  const colors = useCadenceColors()
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      aria-hidden
      style={{ position: 'absolute', right: 9, top, transform: [{ rotate: '-20deg' }] }}
    >
      <Path fill={colors.onFeatured} fillOpacity={0.18} d={outline} />
      <G fill={colors.onFeatured} fillOpacity={0.85}>
        <Rect x={14} y={55} width={92} height={10} rx={5} />
        {[21, 35, 73, 87].map((x, i) => (
          <Rect key={x} x={x} y={i % 3 ? 30 : 40} width={12} height={i % 3 ? 60 : 40} rx={5} />
        ))}
      </G>
    </Svg>
  )
}
