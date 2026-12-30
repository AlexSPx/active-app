import { usePathname, Slot, Stack } from 'expo-router'
import { Platform, View } from 'react-native'
import { LibraryTabs } from '../../../navigation/LibraryTabs'
import { useTabHeaderOptions } from '../../../navigation/useTabHeaderOptions'

export default function WorkoutsLayout() {
  const pathname = usePathname()
  const options = useTabHeaderOptions()
  const current = pathname.endsWith('/routines') ? 'Routines' : 'Workouts'

  if (Platform.OS === 'ios') {
    return (
      <Stack screenOptions={{ ...options, animation: 'none' }}>
        <Stack.Screen name="index" options={{ title: 'Workouts' }} />
        <Stack.Screen name="routines" options={{ title: 'Routines' }} />
      </Stack>
    )
  }
  return (
    <View className="flex-1 bg-background">
      <View className="mb-compact w-full max-w-3xl self-center px-page">
        <LibraryTabs current={current} />
      </View>
      <View className="flex-1">
        <Slot />
      </View>
    </View>
  )
}
