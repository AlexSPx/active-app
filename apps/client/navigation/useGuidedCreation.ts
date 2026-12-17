import { useCallback, useState } from 'react'
import { BackHandler, Keyboard } from 'react-native'
import { useFocusEffect } from 'expo-router'

export function useGuidedCreation(enabled: boolean, busy: boolean) {
  const [step, setStep] = useState<1 | 2>(1)
  const [attempted, setAttempted] = useState(false)
  const change = useCallback((next: 1 | 2) => {
    Keyboard.dismiss()
    setAttempted(false)
    setStep(next)
  }, [])
  useFocusEffect(
    useCallback(() => {
      if (!enabled || step !== 2) return
      const listener = BackHandler.addEventListener('hardwareBackPress', () => {
        if (!busy) change(1)
        return true
      })
      return () => listener.remove()
    }, [enabled, step, busy, change])
  )
  return { step, attempted, setAttempted, change }
}
