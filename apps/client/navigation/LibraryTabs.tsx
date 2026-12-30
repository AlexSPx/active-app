import { useRouter } from 'expo-router'
import { WorkoutTabs } from './WorkoutTabs'

export function LibraryTabs({ current }: { current: 'Routines' | 'Workouts' }) {
  const router = useRouter()
  return (
    <WorkoutTabs
      current={current}
      onSelect={(tab) =>
        router.replace(tab === 'Routines' ? '/(tabs)/(workouts)/routines' : '/(tabs)/(workouts)')
      }
    />
  )
}
