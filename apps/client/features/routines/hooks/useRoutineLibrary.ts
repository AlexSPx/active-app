import { useEffect, useMemo, useState } from 'react'
import { useNavigation, router } from 'expo-router'
import { useRoutines, useActiveRoutine, useRoutineMutations } from '../index'
import { useWorkouts, useWorkoutRecords } from '../../workouts'
import { usePreventRemove } from 'expo-router/react-navigation'
import { syncEngine } from '../../../lib/sync'
import { parseServerUtcDate, routinePatternIndex, sameDay, startOfWeek } from '../../../utils/date'
import type { Routine } from '../../../types/routine'

export type ActiveRoutineScheduleItem = {
  key: string
  dayLabel: string
  workoutId: string | null
  title: string
  status: 'Completed' | 'Today' | 'Planned'
  completed: boolean
}

const shortWeekdayFormatter = new Intl.DateTimeFormat('en-US', { weekday: 'short' })

export function useRoutineLibrary() {
  const navigation = useNavigation()
  const library = useRoutines()
  const active = useActiveRoutine()
  const mutations = useRoutineMutations()
  const workoutsQuery = useWorkouts()
  const recordsQuery = useWorkoutRecords?.()
  const workouts = workoutsQuery?.workouts ?? []
  const workoutRecords = recordsQuery?.workoutRecords ?? []
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [reconciling, setReconciling] = useState(false)
  const busy = mutations.loading || reconciling
  const routines = library.routines.map((routine) => ({
    ...routine,
    id: syncEngine.resolveId('routines', routine.id),
    pattern: routine.pattern.map((day) => ({
      ...day,
      workoutId: day.workoutId ? syncEngine.resolveId('workouts', day.workoutId) : day.workoutId,
    })),
  }))
  const activeRoutineId = active.activeRoutine
    ? syncEngine.resolveId('routines', active.activeRoutine.id)
    : null

  const activeRoutineSchedule = useMemo<{
    items: ActiveRoutineScheduleItem[]
    completedCount: number
    totalCount: number
  }>(() => {
    const activeRoutine = routines.find((routine) => routine.id === activeRoutineId)
    if (!activeRoutine) return { items: [], completedCount: 0, totalCount: 0 }

    const workoutById = new Map(
      workouts.map((workout) => [syncEngine.resolveId('workouts', workout.id), workout])
    )
    const today = new Date()
    const monday = startOfWeek(today)
    const nextMonday = new Date(monday)
    nextMonday.setDate(monday.getDate() + 7)

    if (activeRoutine.routineType === 'WEEKLY_COMPLETION') {
      const completedWorkoutIds = new Set<string>()
      for (const record of workoutRecords) {
        const date = parseServerUtcDate(record.createdAt)
        if (!Number.isFinite(date.getTime()) || date < monday || date >= nextMonday) continue
        if (record.workoutId) {
          completedWorkoutIds.add(syncEngine.resolveId('workouts', record.workoutId))
        }
      }
      const trainingDays = [...activeRoutine.pattern]
        .sort((a, b) => a.dayIndex - b.dayIndex)
        .filter((day) => day.dayType === 'WORKOUT' && day.workoutId)
      const items: ActiveRoutineScheduleItem[] = trainingDays.map((day, idx) => {
        const workout = day.workoutId ? workoutById.get(day.workoutId) : undefined
        const completed = day.workoutId ? completedWorkoutIds.has(day.workoutId) : false
        return {
          key: `${day.dayIndex}-${day.workoutId ?? idx}`,
          dayLabel: `#${idx + 1}`,
          workoutId: workout?.id ?? day.workoutId,
          title: workout?.title ?? 'Workout',
          status: completed ? 'Completed' : 'Planned',
          completed,
        }
      })
      return {
        items,
        completedCount: items.filter((item) => item.completed).length,
        totalCount: items.length,
      }
    }

    const completedByDay = new Map<number, Set<string>>()
    for (const record of workoutRecords) {
      const date = parseServerUtcDate(record.createdAt)
      if (!Number.isFinite(date.getTime()) || date < monday || date >= nextMonday) continue
      const key = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
      const ids = completedByDay.get(key) ?? new Set<string>()
      if (record.workoutId) ids.add(syncEngine.resolveId('workouts', record.workoutId))
      completedByDay.set(key, ids)
    }

    const items: ActiveRoutineScheduleItem[] = []
    for (let i = 0; i < 7; i++) {
      const date = new Date(monday)
      date.setDate(monday.getDate() + i)
      const patternIndex = routinePatternIndex(
        activeRoutine.startDate,
        activeRoutine.pattern.length,
        date
      )
      if (patternIndex < 0) continue
      const entry = activeRoutine.pattern[patternIndex]
      if (!entry || entry.dayType !== 'WORKOUT' || !entry.workoutId) continue
      const workout = workoutById.get(entry.workoutId)
      const dayKey = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
      const completed = completedByDay.get(dayKey)?.has(entry.workoutId) ?? false
      const isToday = sameDay(date, today)
      items.push({
        key: `${dayKey}-${entry.workoutId}`,
        dayLabel: shortWeekdayFormatter.format(date),
        workoutId: workout?.id ?? entry.workoutId,
        title: workout?.title ?? 'Workout',
        status: completed ? 'Completed' : isToday ? 'Today' : 'Planned',
        completed,
      })
    }
    return {
      items,
      completedCount: items.filter((item) => item.completed).length,
      totalCount: items.length,
    }
  }, [activeRoutineId, routines, workoutRecords, workouts])

  useEffect(
    () =>
      navigation.addListener('focus', () => {
        if (library.isStale) void library.refetch()
        if (active.isStale) void active.refetch()
      }),
    [navigation, library.isStale, library.refetch, active.isStale, active.refetch]
  )
  usePreventRemove(pendingDeleteId !== null, () => {
    if (!busy) setPendingDeleteId(null)
  })
  const refresh = async () => {
    setRefreshing(true)
    try {
      await Promise.all([library.refetch(), active.refetch()])
    } finally {
      setRefreshing(false)
    }
  }
  const reconcile = async (action: () => Promise<unknown>) => {
    if (busy) return
    mutations.clearError()
    setReconciling(true)
    try {
      if (await action()) await Promise.all([library.refetch(), active.refetch()])
    } finally {
      setReconciling(false)
    }
  }
  return {
    routines,
    hasWorkouts: workouts.length > 0,
    loading: library.loading,
    error: library.error,
    mutationError: mutations.error,
    activeRoutineId,
    activeRoutineSchedule,
    busy,
    refreshing: refreshing || active.loading,
    refresh,
    retry: library.refetch,
    create: () => router.push('/routines/new'),
    createWorkout: () => router.push('/workouts/new'),
    edit: (routine: Routine) =>
      router.push({
        pathname: '/routines/edit',
        params: { id: syncEngine.resolveId('routines', routine.id) },
      }),
    detail: (routine: Routine) =>
      router.push({
        pathname: '/routines/[id]',
        params: { id: syncEngine.resolveId('routines', routine.id) },
      }),
    openWorkout: (workoutId: string) =>
      router.push({
        pathname: '/workouts/[id]',
        params: { id: syncEngine.resolveId('workouts', workoutId) },
      }),
    activate: (id: string) =>
      reconcile(() => mutations.activateRoutine(syncEngine.resolveId('routines', id))),
    startToday: (id: string) =>
      reconcile(() =>
        mutations.updateRoutine(syncEngine.resolveId('routines', id), {
          startDate: new Date().toISOString(),
        })
      ),
    requestDelete: (id: string) => {
      mutations.clearError()
      setPendingDeleteId(id)
    },
    confirmOpen: pendingDeleteId !== null,
    setConfirmOpen: (open: boolean) => {
      if (!open && !busy) setPendingDeleteId(null)
    },
    confirmDelete: async () => {
      if (!pendingDeleteId || busy) return
      setReconciling(true)
      try {
        if (!(await mutations.deleteRoutine(syncEngine.resolveId('routines', pendingDeleteId))))
          return
        await Promise.all([library.refetch(), active.refetch()])
        setPendingDeleteId(null)
      } finally {
        setReconciling(false)
      }
    },
  }
}
