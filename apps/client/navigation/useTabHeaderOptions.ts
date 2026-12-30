import { useRouter } from 'expo-router'
import type { NativeStackNavigationOptions } from 'expo-router/native-stack'
import { useCadenceColors } from '../components/ui/useCadenceColors'

export function useTabHeaderOptions(): NativeStackNavigationOptions {
  const colors = useCadenceColors()
  const settings = useSettingsButton()
  return {
    headerLargeTitleEnabled: true,
    headerTransparent: true,
    headerTintColor: colors.accent,
    headerTitleStyle: { color: colors.foreground },
    headerLargeTitleStyle: { color: colors.foreground },
    contentStyle: { backgroundColor: colors.background },
    unstable_headerRightItems: () => [settings],
  }
}

export function useSettingsButton() {
  const router = useRouter()
  return {
    type: 'button',
    label: 'Settings',
    accessibilityLabel: 'Settings',
    accessibilityHint: 'Open your profile and app settings',
    icon: { type: 'sfSymbol', name: 'gearshape' },
    onPress: () => router.push('/settings'),
  } as const
}
