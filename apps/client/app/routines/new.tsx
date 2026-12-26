import { useLocalSearchParams } from 'expo-router'
import { RoutineForm } from '../../features/routines/components/RoutineForm'
import { useRoutineMutations } from '../../features/routines'

export default function NewRoutinePage() {
  const { onboarding } = useLocalSearchParams<{ onboarding?: string }>()
  const { createRoutine, loading, error, clearError } = useRoutineMutations()
  return (
    <RoutineForm
      onboarding={onboarding === '1'}
      loading={loading}
      error={error}
      onClearError={clearError}
      onSave={async (data, drafts) => {
        const payload = {
          name: data.name.trim(),
          description: data.description?.trim() || undefined,
          routineType: data.routineType,
          pattern: data.pattern.map((day, index) => ({
            ...day,
            dayIndex: index + 1,
            workoutId: day.dayType === 'REST' ? null : day.workoutId,
          })),
          active: data.active,
          ...(data.active ? { startDate: data.startDate.toISOString() } : {}),
        }
        const created = await createRoutine(payload, drafts)
        if (!created) return false
        return true
      }}
    />
  )
}
