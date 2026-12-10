import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useExerciseRepository, useWorkoutRepository } from '../../../lib/hooks/useRepository'
import { useProfileQueryKeys } from '../../../lib/hooks/useProfileQueryKeys'
import { launchFacade } from '../../launch/launchFacade'
import type { ExerciseLogResponse, WorkoutRecord } from '../../../types/api'

export interface ProgressionDataPoint {
  date: string
  value: number
  label: string
  isPersonalRecord?: boolean
  workoutRecord?: { id: string; name: string }
}

export interface ExerciseProgressionData {
  exerciseId: string
  exerciseName: string
  oneRmProgression: ProgressionDataPoint[]
  volumeProgression: ProgressionDataPoint[]
  maxWeightProgression: ProgressionDataPoint[]
  lastWorkout?: ExerciseLogResponse
  personalRecords: {
    oneRm?: number
    volume?: number
    maxWeight?: number
  }
}

type ProgressionLog = ExerciseLogResponse & { workoutRecord?: { id: string; name: string } }

function processExerciseLogs(logs: ProgressionLog[]): ExerciseProgressionData {
  if (logs.length === 0) {
    throw new Error('No exercise data available')
  }

  const sortedLogs = [...logs].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  )

  const firstLog = sortedLogs[0]
  const exerciseName = firstLog.exerciseName
  const exerciseIdFromLog = firstLog.exerciseId

  // Calculate progression data
  const oneRmProgression: ProgressionDataPoint[] = []
  const volumeProgression: ProgressionDataPoint[] = []
  const maxWeightProgression: ProgressionDataPoint[] = []

  let maxOneRm = 0
  let maxVolume = 0
  let maxWeight = 0

  sortedLogs.forEach((log) => {
    const date = new Date(log.createdAt).toISOString().split('T')[0] // YYYY-MM-DD format

    // Calculate estimated 1RM if not provided
    let estimatedOneRm = log.achievedOneRmValue || 0
    if (!estimatedOneRm && log.weight.length > 0 && log.reps.length > 0) {
      // Use Epley formula: 1RM = weight * (1 + reps/30)
      const maxWeightInSession = Math.max(...log.weight.filter((w) => w > 0))
      const repsAtMaxWeight = log.reps[log.weight.findIndex((w) => w === maxWeightInSession)]
      if (maxWeightInSession > 0 && repsAtMaxWeight > 0) {
        estimatedOneRm = maxWeightInSession * (1 + repsAtMaxWeight / 30)
      }
    }

    // Calculate total volume
    let totalVolume = log.achievedTotalVolumeValue || 0
    if (!totalVolume && log.weight.length > 0 && log.reps.length > 0) {
      totalVolume = log.weight.reduce((sum, weight, index) => {
        const reps = log.reps[index] || 0
        return sum + weight * reps
      }, 0)
    }

    // Find max weight in session
    const sessionMaxWeight =
      log.weight.length > 0 ? Math.max(...log.weight.filter((w) => w > 0)) : 0

    // Track if this is a personal record
    const isOneRmPR = estimatedOneRm > maxOneRm
    const isVolumePR = totalVolume > maxVolume
    const isMaxWeightPR = sessionMaxWeight > maxWeight

    // Update maximums
    if (isOneRmPR) maxOneRm = estimatedOneRm
    if (isVolumePR) maxVolume = totalVolume
    if (isMaxWeightPR) maxWeight = sessionMaxWeight

    // Add data points
    if (estimatedOneRm > 0) {
      oneRmProgression.push({
        date,
        value: Math.round(estimatedOneRm * 10) / 10,
        label: `${Math.round(estimatedOneRm * 10) / 10}kg`,
        isPersonalRecord: isOneRmPR,
        workoutRecord: log.workoutRecord,
      })
    }

    if (totalVolume > 0) {
      volumeProgression.push({
        date,
        value: Math.round(totalVolume),
        label: `${Math.round(totalVolume)}kg`,
        isPersonalRecord: isVolumePR,
        workoutRecord: log.workoutRecord,
      })
    }

    if (sessionMaxWeight > 0) {
      maxWeightProgression.push({
        date,
        value: sessionMaxWeight,
        label: `${sessionMaxWeight}kg`,
        isPersonalRecord: isMaxWeightPR,
        workoutRecord: log.workoutRecord,
      })
    }
  })

  return {
    exerciseId: exerciseIdFromLog,
    exerciseName,
    oneRmProgression,
    volumeProgression,
    maxWeightProgression,
    lastWorkout: sortedLogs[sortedLogs.length - 1],
    personalRecords: {
      oneRm: maxOneRm > 0 ? Math.round(maxOneRm * 10) / 10 : undefined,
      volume: maxVolume > 0 ? Math.round(maxVolume) : undefined,
      maxWeight: maxWeight > 0 ? maxWeight : undefined,
    },
  }
}

function localExerciseLogs(
  records: WorkoutRecord[],
  exerciseId: string,
  exerciseName: string
): ProgressionLog[] {
  return records.flatMap((record) =>
    record.exerciseRecords.flatMap((exercise, index) => {
      const wanted = exerciseName.trim().toLowerCase()
      const matches = exercise.exerciseId
        ? exercise.exerciseId === exerciseId
        : exercise.exerciseName === exerciseId ||
          (wanted !== '' && exercise.exerciseName.trim().toLowerCase() === wanted)
      if (!matches) return []

      return [
        {
          exerciseRecordId: `${record.id}:${index}`,
          workoutRecord: record.id ? { id: record.id, name: record.workoutTitle } : undefined,
          exerciseId,
          exerciseName,
          createdAt: record.createdAt,
          reps: exercise.reps,
          weight: exercise.weight,
          durationSeconds: exercise.durationSeconds ?? undefined,
          notes: exercise.notes ?? undefined,
          achievedOneRmValue: exercise.achievedOneRmValue ?? undefined,
          achievedOneRmSetIndex: exercise.achievedOneRmSetIndex ?? undefined,
          achievedTotalVolumeValue: exercise.achievedTotalVolumeValue ?? undefined,
        },
      ]
    })
  )
}

export function useExerciseProgression(exerciseId: string | null, exerciseName: string) {
  const repo = useExerciseRepository()
  const workoutRepo = useWorkoutRepository()
  const ownerKeys = useProfileQueryKeys()
  const local = launchFacade.api.backendMode() === 'device'

  const localQuery = useQuery({
    queryKey: ownerKeys.records.list(),
    networkMode: 'always',
    queryFn: () => workoutRepo.getAllRecords(),
    enabled: local && !!exerciseId,
    staleTime: 1000 * 60 * 5,
  })

  const remoteQuery = useQuery({
    queryKey: ownerKeys.exercises.logs(exerciseId || ''),
    networkMode: 'online',
    queryFn: async () => {
      if (!exerciseId) throw new Error('No exercise ID provided')
      return processExerciseLogs(await repo.getLogs(exerciseId))
    },
    enabled: !local && !!exerciseId,
    staleTime: 1000 * 60 * 60 * 3, // 3 hours
  })

  const localResult = useMemo(() => {
    if (!local || !exerciseId || !localQuery.data) return { data: null, error: null }
    const logs = localExerciseLogs(localQuery.data, exerciseId, exerciseName)
    if (logs.length === 0) return { data: null, error: 'No exercise data available' }
    return { data: processExerciseLogs(logs), error: null }
  }, [local, exerciseId, exerciseName, localQuery.data])

  return {
    data: local ? localResult.data : (remoteQuery.data ?? null),
    isLoading: local ? localQuery.isLoading : remoteQuery.isLoading,
    error: local
      ? (localQuery.error?.message ?? localResult.error)
      : (remoteQuery.error?.message ?? null),
    refetch: async () => {
      await (local ? localQuery : remoteQuery).refetch()
    },
  }
}
