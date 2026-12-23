import { useLocalSearchParams, useRouter } from 'expo-router'
import { useActiveRoutine } from '../../routines'
import { useWorkout } from './useWorkout'
import { useWorkoutIdRemap } from './useWorkoutIdRemap'
import { summarizeWorkoutExercises } from '../../../utils/workoutUtils'
import { syncEngine } from '../../../lib/sync'

export function useWorkoutDetail() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const router = useRouter()
  const workoutId = id && syncEngine.resolveId('workouts', id)
  const { workout, loading, error } = useWorkout(workoutId || id)
  const activeRoutineQuery = useActiveRoutine?.()
  const activeRoutine = activeRoutineQuery?.activeRoutine ?? null
  useWorkoutIdRemap(id)
  const exercises = workout?.workoutTemplate.exercises ?? []
  const { strengthSets, intervals } = summarizeWorkoutExercises(exercises, 0)
  const totalSets = strengthSets + intervals
  const setsLabel = `${totalSets} ${totalSets === 1 ? 'set' : 'sets'}`
  const resolvedId = workout ? syncEngine.resolveId('workouts', workout.id) : null
  const routineName =
    activeRoutine &&
    resolvedId &&
    activeRoutine.pattern.some(
      (day) => day.workoutId && syncEngine.resolveId('workouts', day.workoutId) === resolvedId
    )
      ? activeRoutine.name
      : null

  return {
    workout,
    exercises,
    loading,
    error,
    totalSets,
    setsLabel,
    routineName,
    goBack: () => router.back(),
    editWorkout: () => {
      if (workout) router.push({ pathname: '/workouts/edit', params: { id: workout.id } })
    },
    duplicateWorkout: () => {
      if (workout) router.push({ pathname: '/workouts/new', params: { duplicateId: workout.id } })
    },
  }
}
