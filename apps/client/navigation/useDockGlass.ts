import { isGlassEffectAPIAvailable, isLiquidGlassAvailable } from 'expo-glass-effect'
import { useEffect, useState } from 'react'
import { AccessibilityInfo, Platform } from 'react-native'
import type { DockBackdropProps } from './DockBackdrop'
import { useUniwind } from 'uniwind'

export function useDockGlass(): DockBackdropProps['scheme'] | undefined {
  const { theme } = useUniwind()
  const [enabled, setEnabled] = useState(false)

  useEffect(() => {
    if (Platform.OS !== 'ios') return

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

  if (!enabled) return undefined
  if (!isGlassEffectAPIAvailable() || !isLiquidGlassAvailable()) return 'material'
  return theme.endsWith('dark') ? 'dark' : 'light'
}
