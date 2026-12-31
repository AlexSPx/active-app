import { Platform, useWindowDimensions } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

export const dockShadow = {
  boxShadow: '0 2px 6px #170e2426, 0 1px 2px #170e2417',
}

export function useDockLayout() {
  const { width, fontScale } = useWindowDimensions()
  const { left, right } = useSafeAreaInsets()
  const compact = width - left - right <= 335
  const ios = Platform.OS === 'ios'
  const iosHeight = compact ? 56 : 62
  return {
    side: compact ? 6 : 10,
    gap: compact ? 6 : 8,
    coachSize: ios ? iosHeight : compact ? 50 : 56,
    labelPadding: compact ? 7 : 12,
    labelGap: compact ? 4 : 6,
    height: ios ? iosHeight : 56 + Math.max(0, fontScale - 1) * 18,
    largeText: fontScale > 1.3,
  }
}
