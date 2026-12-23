import { usePathname, useRouter, Slot } from 'expo-router'
import { View } from 'react-native'
import { WorkoutTabs } from '../../../navigation/WorkoutTabs'

export default function WorkoutsLayout() {
  const pathname = usePathname()
  const router = useRouter()
  const current = pathname.endsWith('/routines') ? 'Routines' : 'Workouts'

  return (
    <View className="flex-1 bg-background">
      <View className="mb-compact w-full max-w-3xl self-center px-page">
        <WorkoutTabs
          current={current}
          onSelect={(tab) =>
            router.replace(
              tab === 'Routines' ? '/(tabs)/(workouts)/routines' : '/(tabs)/(workouts)'
            )
          }
        />
      </View>
      <View className="flex-1">
        <Slot />
      </View>
    </View>
  )
}
