import { Capsule } from '@expo/ui/swift-ui'
import { foregroundStyle } from '@expo/ui/swift-ui/modifiers'
import { GlassView } from 'expo-glass-effect'
import { View } from 'react-native'
import { ThemedHost } from '../components/ui/ThemedHost.ios'
import type { DockBackdropProps } from './DockBackdrop'

const fill = { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 } as const

export function DockBackdrop({ scheme, radius }: DockBackdropProps) {
  if (scheme === 'material') {
    return (
      <View
        pointerEvents="none"
        style={{ ...fill, borderRadius: radius, boxShadow: '0 3px 14px #15111e22' }}
      >
        <ThemedHost style={fill}>
          <Capsule modifiers={[foregroundStyle({ type: 'material', material: 'thin' })]} />
        </ThemedHost>
        <View style={{ ...fill, borderRadius: radius, borderWidth: 1, borderColor: '#ffffff70' }} />
      </View>
    )
  }
  return (
    <GlassView
      pointerEvents="none"
      glassEffectStyle="regular"
      colorScheme={scheme}
      style={{ ...fill, borderRadius: radius }}
    />
  )
}
