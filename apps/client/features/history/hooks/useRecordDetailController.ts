import { useMemo, useState } from 'react'
import { useWorkoutMutations, useWorkoutRecords, useWorkouts } from '../../workouts'

import { supersetPositions } from '../../workouts/supersets'
import type { ApiWorkout, WorkoutRecord } from '../../../types/api'

// Records created before grouping was saved can only be reconstructed from an unchanged plan.
function restoreLegacyPairs(record: WorkoutRecord, workout?: ApiWorkout) {
  if (!workout || !record.startTime || record.exerciseRecords.some((e) => e.superset)) return record
  if (!(Date.parse(workout.updatedAt) <= Date.parse(record.startTime))) return record
  const plan = workout.workoutTemplate.exercises
  if (
    plan.length !== record.exerciseRecords.length ||
    plan.some((e, i) => e.exerciseId !== record.exerciseRecords[i].exerciseId)
  )
    return record
  const positions = supersetPositions(plan)
  if (!positions.size) return record
  const exerciseRecords = record.exerciseRecords.map((exercise, i) => {
    const position = positions.get(i)
    if (!position) return exercise
    const rounds = exercise.reps.map((_, r) => r + 1)
    return { ...exercise, superset: { ...position, rounds } }
  })
  return { ...record, exerciseRecords }
}

export function useRecordDetailController(id: string) {
  const { workoutRecords, loading, error, refetch } = useWorkoutRecords()
  const {
    deleteWorkoutRecord,
    loading: deleting,
    error: deleteError,
    clearError,
  } = useWorkoutMutations()
  const [confirmationOpen, setConfirmationOpen] = useState(false)
  const { workouts } = useWorkouts()
  const record = useMemo(() => {
    const saved = workoutRecords.find(
      (item) => (item.id ?? `${item.workoutId}-${item.createdAt}`) === id
    )
    return (
      saved &&
      restoreLegacyPairs(
        saved,
        workouts.find((w) => w.id === saved.workoutId)
      )
    )
  }, [workoutRecords, workouts, id])

  const openConfirmation = () => {
    clearError()
    setConfirmationOpen(true)
  }
  const confirmDelete = async () => {
    if (!record?.id || deleting) return false
    const deleted = await deleteWorkoutRecord(record.id)
    if (deleted) setConfirmationOpen(false)
    return deleted
  }

  return {
    record,
    loading,
    error,
    refetch,
    deleting,
    deleteError,
    confirmationOpen,
    openConfirmation,
    cancelConfirmation: () => setConfirmationOpen(false),
    confirmDelete,
  }
}
