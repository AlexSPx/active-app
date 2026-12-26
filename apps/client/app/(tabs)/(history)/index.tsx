import { useRouter } from 'expo-router'
import { HistoryScreen, useHistoryController } from '../../../features/history'
import { useWorkouts } from '../../../features/workouts'

export default function HistoryPage() {
  const router = useRouter()
  const history = useHistoryController()
  const workoutsQuery = useWorkouts?.()
  const hasWorkouts = (workoutsQuery?.workouts?.length ?? 0) > 0

  return (
    <HistoryScreen
      {...history}
      hasWorkouts={hasWorkouts}
      onCreateWorkout={() => router.push('/workouts/new')}
      onGoHome={() => router.push('/(tabs)')}
      onOpenRecord={(item) =>
        router.push({ pathname: '/(tabs)/(history)/record/[id]', params: { id: item.id } })
      }
    />
  )
}
