import { memo, useId } from 'react'
import { View } from 'react-native'
import Svg, {
  Circle,
  Defs,
  G,
  LinearGradient,
  Path,
  RadialGradient,
  Stop,
  Text,
} from 'react-native-svg'
import type { WorkoutBannerId } from '../../../types/workoutBanner'

// These are fixed ink/paper pairs, including in dark mode, just like the mock's
// printed hero. Surrounding surfaces and controls still follow the active theme.
const mint = {
  paper: '#c9e8dc',
  ink: '#153a31',
  muted: '#295147',
  button: '#173f35',
  light: '#e2f5ee',
}
const iris = {
  paper: '#e3dcf9',
  ink: '#30204e',
  muted: '#50406e',
  button: '#392853',
  light: '#f5f0ff',
}
export function bannerColors(banner: WorkoutBannerId) {
  return banner === 'kettlebell' ? iris : mint
}

// Adapted from the approved hero: three rubber plates, knurling and a chrome sleeve.
function Plates({ id }: { id: string }) {
  return (
    <>
      <Defs>
        <LinearGradient id={id + 'rubber'} x2="95%" y2="100%">
          <Stop offset="0" stopColor="#487865" />
          <Stop offset={0.42} stopColor="#214b40" />
          <Stop offset="1" stopColor="#092b24" />
        </LinearGradient>
        <LinearGradient id={id + 'rim'} x2="70%" y2="100%">
          <Stop offset="0" stopColor="#81baa6" />
          <Stop offset={0.46} stopColor="#305f50" />
          <Stop offset="1" stopColor="#102f26" />
        </LinearGradient>
        <LinearGradient id={id + 'metal'} x2="20%" y2="100%">
          <Stop offset="0" stopColor="#f9fff8" />
          <Stop offset={0.21} stopColor="#a7bdb5" />
          <Stop offset={0.55} stopColor="#64837a" />
          <Stop offset={0.75} stopColor="#dfeae3" />
          <Stop offset="1" stopColor="#46695b" />
        </LinearGradient>
      </Defs>
      <G transform="translate(113 119) rotate(34) skewX(5) scale(0.71 1)">
        {[54, 27, 0].map((x) => (
          <G key={x} transform={`translate(${x} ${-x * 0.23})`}>
            <Circle cx={11} cy={-3} r={95} fill={`url(#${id}rim)`} />
            <Circle r={95} fill={`url(#${id}rubber)`} stroke="#497963" strokeWidth={2} />
            <Circle r={84} fill="none" stroke="#88b3a5" />
            <Circle r={71} fill="none" stroke="#0f372e" strokeWidth={10} />
          </G>
        ))}
        <Circle r={66} fill="none" stroke="#799787" strokeWidth={1.5} />
        <Circle
          r={78}
          fill="none"
          stroke="#6b9484"
          strokeWidth={6}
          strokeDasharray={[2.5, 11.91]}
        />
        <Circle r={35} fill="#143a30" stroke="#709480" strokeWidth={2} />
        <Circle r={21} fill={`url(#${id}metal)`} />
        <Circle r={14} fill="#10251e" />
        {[0, 180].map((angle) => (
          <G key={angle} transform={`rotate(${angle})`}>
            <Text fill="#c6e8d7" fontSize={17} fontWeight="600" textAnchor="middle" y={-43}>
              20 KG
            </Text>
          </G>
        ))}
        <Path d="M-5 -14h-37l-3 27h42Q12 0 -5 -14" fill={`url(#${id}metal)`} />
        <Circle cx={-42} r={14} fill="#567568" stroke="#d7e8df" strokeWidth={2} />
        <Circle cx={-42} r={8} fill="#112d26" />
      </G>
    </>
  )
}

function Kettlebell({ id }: { id: string }) {
  const grip = 'M63 113 C39 66 40 29 106 29 S174 66 149 113'
  return (
    <>
      <Defs>
        <LinearGradient id={id + 'grip'} x2="98%" y2="15%">
          <Stop offset="0" stopColor="#281d42" />
          <Stop offset={0.17} stopColor="#9487b2" />
          <Stop offset={0.47} stopColor="#55426c" />
          <Stop offset={0.81} stopColor="#393050" />
          <Stop offset="1" stopColor="#20172f" />
        </LinearGradient>
        <RadialGradient id={id + 'iron'} cx="32%" cy="24%" r="80%">
          <Stop offset="0" stopColor="#9784be" />
          <Stop offset={0.4} stopColor="#634e89" />
          <Stop offset={0.79} stopColor="#382952" />
          <Stop offset="1" stopColor="#1f1633" />
        </RadialGradient>
      </Defs>
      <G transform="rotate(22 104 124)">
        <Path d={grip} fill="none" stroke="#271e3e" strokeWidth={35} />
        <Path d={grip} fill="none" stroke={`url(#${id}grip)`} strokeWidth={30} />
        <Path
          d="M43 69C39 11 124 13 145 30"
          fill="none"
          stroke="#dbc8ff"
          strokeOpacity={0.75}
          strokeWidth={3}
          strokeLinecap="round"
        />
        <Path d="M54 92l-4 -14M157 92l5 -15" fill="none" stroke="#c6adff" strokeWidth={31} />
        <Path
          d="M62 88C13 111 5 188 52 220Q107 228 162 220C210 180 197 106 151 88Q107 68 62 88Z"
          fill={`url(#${id}iron)`}
          stroke="#49365f"
          strokeWidth={2}
        />
        <Path
          d="M35 133Q52 88 111 88"
          fill="none"
          stroke="#baa7dc"
          strokeWidth={3}
          strokeLinecap="round"
        />
        <Circle cx={93} cy={150} r={43} fill="#493662" stroke="#a393bf" strokeWidth={2} />
        <Circle cx={93} cy={150} r={38} fill="#37284f" stroke="#735d96" />
        <Text x={93} y={156} fill="#ede5ff" textAnchor="middle" fontSize={36} fontWeight="700">
          16
        </Text>
        <Text x={93} y={173} fill="#d2c1ec" textAnchor="middle" fontSize={13} fontWeight="600">
          KG
        </Text>
      </G>
    </>
  )
}

interface Props {
  banner: WorkoutBannerId
  thumbnail?: boolean
  compact?: boolean
}

export const WorkoutBannerArt = memo(function WorkoutBannerArt({
  banner,
  thumbnail,
  compact,
}: Props) {
  // A FlashList can have multiple SVGs mounted in the same web document.
  const id = 'banner' + useId().replace(/[^a-zA-Z0-9]/g, '')
  if (banner === 'none') return null
  const bell = banner === 'kettlebell'
  return (
    <View
      pointerEvents="none"
      aria-hidden
      accessible={false}
      style={
        thumbnail
          ? { width: '100%', height: '100%' }
          : {
              position: 'absolute',
              width: bell ? '45%' : '52%',
              maxWidth: bell ? 172 : 222,
              aspectRatio: 210 / 250,
              right: bell ? '-6%' : '-10%',
              top: bell ? -10 : compact ? -22 : -43,
            }
      }
    >
      <Svg
        width="100%"
        height="100%"
        viewBox={thumbnail ? '6 0 210 235' : '0 0 210 250'}
        aria-hidden
      >
        {banner === 'kettlebell' ? <Kettlebell id={id} /> : <Plates id={id} />}
      </Svg>
    </View>
  )
})
