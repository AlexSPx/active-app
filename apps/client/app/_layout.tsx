import '../global.css'
import { useEffect, useRef } from 'react'
import { useFonts } from 'expo-font'
import { SplashScreen } from 'expo-router'
import * as ExpoSplashScreen from 'expo-splash-screen'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { AppLifecycleProvider } from '../providers/AppLifecycleProvider'
import { AppThemeProvider } from '../providers/AppThemeProvider'
import { AuthProvider } from '../contexts/AuthContext'
import { AuthGuard } from '../components/AuthGuard'
import { useAuthStore } from '../stores/authStore'

export {
  // Catch any errors thrown by the Layout component.
  ErrorBoundary,
} from 'expo-router'

export const unstable_settings = {
  anchor: '(tabs)',
}

// Prevent the splash screen from auto-hiding before asset loading and startup readiness are complete.
SplashScreen.preventAutoHideAsync()
ExpoSplashScreen.setOptions?.({ fade: true, duration: 250 })

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    'DM Sans': require('../assets/fonts/DM-Sans-Regular.ttf'),
    'DM Sans Medium': require('../assets/fonts/DM-Sans-Medium.ttf'),
    'DM Sans Semibold': require('../assets/fonts/DM-Sans-SemiBold.ttf'),
  })
  const isStartupReady = useAuthStore((state) => state.isStartupReady)
  const startupError = useAuthStore((state) => state.startupError)
  const isDeviceDataErasing = useAuthStore((state) => state.isDeviceDataErasing)
  const logoutRetryRequired = useAuthStore((state) => state.logoutRetryRequired)
  const splashHiddenRef = useRef(false)

  const fontsReady = Boolean(fontsLoaded || fontError)
  const startupUiReady =
    isStartupReady || Boolean(startupError) || isDeviceDataErasing || logoutRetryRequired

  useEffect(() => {
    if (splashHiddenRef.current || !fontsReady || !startupUiReady) return
    splashHiddenRef.current = true
    // Hide the splash screen only once both fonts and startup state are ready so cold launch transitions cleanly.
    void SplashScreen.hideAsync()
  }, [fontsReady, startupUiReady])

  if (!fontsReady) {
    return null
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <AppThemeProvider>
        <AppLifecycleProvider>
          <AuthProvider>
            <AuthGuard holdSplashForStartup={!startupUiReady} />
          </AuthProvider>
        </AppLifecycleProvider>
      </AppThemeProvider>
    </GestureHandlerRootView>
  )
}
