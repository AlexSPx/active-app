import { toISODate } from '../../../utils/date'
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

function positiveMetric(value?: number) {
  return value !== undefined && Number.isFinite(value) && value > 0 ? value : undefined
}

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
    const date = toISODate(new Date(log.createdAt))
    let best = 0
    let volume = 0
    let sessionMaxWeight = 0

    // History stores completed sets in kg. Working, AMRAP, warm-up (no saved
    // distinction) and drop-set base rows qualify. Timed and unloaded rows do not.
    log.weight.forEach((weight, index) => {
      const reps = log.reps[index]
      if (
        !Number.isFinite(weight) ||
        weight <= 0 ||
        !Number.isInteger(reps) ||
        reps <= 0 ||
        (log.durationSeconds?.[index] ?? 0) > 0
      )
        return

      sessionMaxWeight = Math.max(sessionMaxWeight, weight)
      volume += weight * reps
      // Singles are measured loads. Limit Epley estimates to 2–10 reps.
      if (reps <= 10) best = Math.max(best, reps === 1 ? weight : weight * (1 + reps / 30))
    })

    // Imported PRs are authoritative. Device saves only contain raw sets.
    // Compare at chart precision so displayed ties cannot earn another PR.
    const estimatedOneRm = Math.round((positiveMetric(log.achievedOneRmValue) ?? best) * 10) / 10
    const totalVolume = Math.round(positiveMetric(log.achievedTotalVolumeValue) ?? volume)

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
        value: estimatedOneRm,
        label: `${estimatedOneRm}kg`,
        isPersonalRecord: isOneRmPR,
        workoutRecord: log.workoutRecord,
      })
    }

    if (totalVolume > 0) {
      volumeProgression.push({
        date,
        value: totalVolume,
        label: `${totalVolume}kg`,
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
      oneRm: maxOneRm > 0 ? maxOneRm : undefined,
      volume: maxVolume > 0 ? maxVolume : undefined,
      maxWeight: maxWeight > 0 ? maxWeight : undefined,
    },
  }
}

function localExerciseLogs(
  records: WorkoutRecord[],
  exerciseId: string,
  exerciseName: string
): ProgressionLog[] {
  return records
    .filter(
      (record) =>
        Array.isArray(record.exerciseRecords) && Number.isFinite(Date.parse(record.createdAt))
    )
    .flatMap((record) =>
      record.exerciseRecords.flatMap((exercise, index) => {
        if (
          !exercise ||
          (!exercise.exerciseId && typeof exercise.exerciseName !== 'string') ||
          !Array.isArray(exercise.weight) ||
          !Array.isArray(exercise.reps)
        )
          return []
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

export function localProgression(
  records: WorkoutRecord[],
  exerciseId: string,
  exerciseName: string
) {
  const logs = localExerciseLogs(records, exerciseId, exerciseName)
  return logs.length ? processExerciseLogs(logs) : null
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
