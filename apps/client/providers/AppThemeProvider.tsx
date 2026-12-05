import { useEffect } from 'react'
import { Appearance, AppState, Platform, useColorScheme } from 'react-native'
import { DarkTheme, DefaultTheme, ThemeProvider } from 'expo-router/react-navigation'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { Uniwind } from 'uniwind'
import { useSettingsStore } from '../features/settings'
import { getMaterialThemeColors } from '../features/settings/appearance/palettes'
import { FeedbackProvider } from '../components/feedback/FeedbackProvider'

export function AppThemeProvider({ children }: { children: React.ReactNode }) {
  const colorScheme = useColorScheme()
  const theme = useSettingsStore((state) => state.theme)
  const palette = useSettingsStore((state) => state.colorScheme)
  const activeTheme = theme === 'system' ? (colorScheme === 'dark' ? 'dark' : 'light') : theme

  useEffect(() => {
    if (palette === 'cadence') {
      Uniwind.setTheme(theme)
      return
    }

    const materialTheme = activeTheme === 'dark' ? 'material-dark' : 'material-light'
    const updatePalette = () => {
      Uniwind.updateCSSVariables(materialTheme, getMaterialThemeColors(palette, activeTheme))
    }
    updatePalette()
    Uniwind.setTheme(materialTheme)

    if (Platform.OS !== 'web' && theme !== 'system') {
      Appearance.setColorScheme(theme)
    }

    if (palette === 'device' && Platform.OS === 'android') {
      const subscription = AppState.addEventListener('change', (state) => {
        if (state === 'active') updatePalette()
      })
      return () => subscription.remove()
    }
  }, [activeTheme, palette, theme])

  useEffect(() => {
    if (typeof document === 'undefined') return

    const colors = palette === 'cadence' ? undefined : getMaterialThemeColors(palette, activeTheme)
    const background =
      colors?.['--color-background'] ?? (activeTheme === 'dark' ? '#2D2235' : '#FAF7FC')
    const foreground =
      colors?.['--color-foreground'] ?? (activeTheme === 'dark' ? '#FAF5FC' : '#2D2235')
    document.documentElement.style.colorScheme = activeTheme
    document.documentElement.style.backgroundColor = background
    document.body.style.backgroundColor = background
    document.body.style.color = foreground
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', background)
  }, [activeTheme, palette])

  return (
    <SafeAreaProvider>
      <ThemeProvider value={activeTheme === 'dark' ? DarkTheme : DefaultTheme}>
        <FeedbackProvider>{children}</FeedbackProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  )
}
