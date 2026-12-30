import type { ReactNode } from 'react'
import { StyleSheet } from 'react-native'
import { ScreenStack, ScreenStackItem } from 'react-native-screens'
import { useCadenceColors } from '../components/ui/useCadenceColors'
import { useSettingsButton } from './useTabHeaderOptions'

// Keep Today as the direct index route. A nested index competes with History for "/".
export function TodayNavigation({ children }: { children: ReactNode }) {
  const colors = useCadenceColors()
  const { label, ...settings } = useSettingsButton()
  return (
    <ScreenStack style={{ flex: 1 }}>
      <ScreenStackItem
        screenId="today"
        activityState={2}
        style={StyleSheet.absoluteFill}
        headerConfig={{
          title: 'Today',
          largeTitle: true,
          translucent: true,
          backgroundColor: 'transparent',
          largeTitleBackgroundColor: 'transparent',
          hideShadow: true,
          color: colors.accent,
          titleColor: colors.foreground,
          largeTitleColor: colors.foreground,
          headerRightBarButtonItems: [{ ...settings, title: label }],
        }}
      >
        {children}
      </ScreenStackItem>
    </ScreenStack>
  )
}
