import { useEffect, useState } from 'react'
import { AppState } from 'react-native'

export function useSessionClock() {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const sync = () => setNow(Date.now())
    const interval = setInterval(sync, 500)
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') sync()
    })
    return () => {
      clearInterval(interval)
      subscription.remove()
    }
  }, [])
  return now
}

export function remainingSeconds(deadlineMs: number | null | undefined, now: number) {
  return deadlineMs == null ? 0 : Math.max(0, Math.ceil((deadlineMs - now) / 1000))
}

export function formatSeconds(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}
