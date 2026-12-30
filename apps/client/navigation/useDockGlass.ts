import {
  isGlassEffectAPIAvailable,
  isLiquidGlassAvailable,
  type GlassColorScheme,
} from 'expo-glass-effect'
import { useEffect, useState } from 'react'
import { AccessibilityInfo, Platform } from 'react-native'
import { useUniwind } from 'uniwind'

export function useDockGlass(): GlassColorScheme | undefined {
  const { theme } = useUniwind()
  const [enabled, setEnabled] = useState(false)

  useEffect(() => {
    if (Platform.OS !== 'ios' || !isGlassEffectAPIAvailable() || !isLiquidGlassAvailable()) return

    let awaitingInitialValue = true
    const subscription = AccessibilityInfo.addEventListener(
      'reduceTransparencyChanged',
      (reduce) => {
        awaitingInitialValue = false
        setEnabled(!reduce)
      }
    )
    AccessibilityInfo.isReduceTransparencyEnabled().then((reduce) => {
      if (awaitingInitialValue) setEnabled(!reduce)
    })
    return () => {
      awaitingInitialValue = false
      subscription.remove()
    }
  }, [])

  if (enabled) return theme.endsWith('dark') ? 'dark' : 'light'
}
