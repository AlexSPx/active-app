import { useState } from 'react'
import { useRouter } from 'expo-router'
import { useActiveRoutine, useRoutines } from '../../routines'
import { useWorkoutManagement, useWorkouts, useWorkoutRecords } from '../../workouts'
import type { ApiWorkout, WorkoutRecord } from '../../../types/api'
import {
  formatWeekRange,
  parseServerUtcDate,
  routinePatternIndex,
  sameDay,
  startOfWeek,
} from '../../../utils/date'

const shortWeekdayFormatter = new Intl.DateTimeFormat('en-US', { weekday: 'short' })
const weekdayFormatter = new Intl.DateTimeFormat('en-GB', { weekday: 'long' })
const dayMonthFormatter = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long' })

type WeekDayBase = {
  date: Date
  weekday: string
  isToday: boolean
  isSelected: boolean
  completed?: boolean
}

export type TrainingHomeWeekDay =
  | (WeekDayBase & { kind: 'scheduled'; workout: ApiWorkout })
  | (WeekDayBase & { kind: 'unavailable'; workoutId: string | null })
  | (WeekDayBase & { kind: 'rest' })
  | (WeekDayBase & { kind: 'before-routine' })
  | (WeekDayBase & { kind: 'unplanned' })
  | (WeekDayBase & { kind: 'setup' })

export type TrainingHomeWeekPlan =
  | { kind: 'setup'; weekRange: string; days: TrainingHomeWeekDay[] }
  | { kind: 'cycle'; routineName: string; weekRange: string; days: TrainingHomeWeekDay[] }
  | {
      kind: 'flexible'
      routineName: string
      weekRange: string
      workouts: Array<{
        id: string
        workout: ApiWorkout | null
        completedRecord: WorkoutRecord | null
      }>
      completedCount: number | null
    }

export type TrainingHomeSession =
  | { kind: 'scheduled'; date: Date; workout: ApiWorkout }
  | { kind: 'unavailable'; date: Date; workoutId: string | null }
  | { kind: 'rest'; date: Date }
  | { kind: 'before-routine'; date: Date }
  | { kind: 'unplanned'; date: Date }

export type TrainingHomeSetup =
  | {
      kind: 'first-workout'
      title: string
      description: string
      actionLabel: string
      onAction: () => void
    }
  | {
      kind: 'create-routine'
      title: string
      description: string
      actionLabel: string
      onAction: () => void
    }
  | {
      kind: 'choose-routine'
      title: string
      description: string
      actionLabel: string
      onAction: () => void
    }

export type TrainingHomeState =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | {
      kind: 'setup'
      setup: TrainingHomeSetup
      weekPlan: Extract<TrainingHomeWeekPlan, { kind: 'setup' }>
    }
  | {
      kind: 'plan'
      weekPlan: Exclude<TrainingHomeWeekPlan, { kind: 'setup' }>
      selectedSession: TrainingHomeSession | null
    }

function getWeekPlan(input: {
  routine: ReturnType<typeof useActiveRoutine>['activeRoutine']
  workouts: ApiWorkout[]
  selectedDate: Date
  today: Date
  records: WorkoutRecord[] | null
}): TrainingHomeWeekPlan {
  const { routine, workouts, selectedDate, today, records } = input
  const weekRange = formatWeekRange(today)
  const workoutById = new Map(workouts.map((workout) => [workout.id, workout]))

  if (routine?.routineType === 'WEEKLY_COMPLETION') {
    const workoutIds = [
      ...new Set(
        routine.pattern
          .filter((day) => day.dayType === 'WORKOUT' && day.workoutId)
          .flatMap((day) => (day.dayType === 'WORKOUT' && day.workoutId ? [day.workoutId] : []))
      ),
    ]

    const monday = startOfWeek(today)
    const nextMonday = new Date(monday)
    nextMonday.setDate(monday.getDate() + 7)
    const completedByWorkout = new Map<string, WorkoutRecord>()
    for (const record of records ?? []) {
      const date = parseServerUtcDate(record.createdAt)
      if (
        !record.workoutId ||
        date < monday ||
        date >= nextMonday ||
        !Number.isFinite(date.getTime())
      )
        continue
      const previous = completedByWorkout.get(record.workoutId)
      if (!previous || date > parseServerUtcDate(previous.createdAt)) {
        completedByWorkout.set(record.workoutId, record)
      }
    }

    return {
      kind: 'flexible',
      routineName: routine.name,
      weekRange,
      workouts: workoutIds.map((id) => ({
        id,
        workout: workoutById.get(id) ?? null,
        completedRecord: completedByWorkout.get(id) ?? null,
      })),
      completedCount:
        records === null ? null : workoutIds.filter((id) => completedByWorkout.has(id)).length,
    }
  }

  const monday = startOfWeek(today)
  const completedDays = new Map<number, Set<string>>()
  const horizon = new Date(monday)
  horizon.setDate(horizon.getDate() + 14)
  for (const record of records ?? []) {
    const date = parseServerUtcDate(record.createdAt)
    if (!Number.isFinite(date.getTime()) || date < monday || date >= horizon) continue
    const key = date.setHours(0, 0, 0, 0)
    const ids = completedDays.get(key) ?? new Set<string>()
    if (record.workoutId) ids.add(record.workoutId)
    completedDays.set(key, ids)
  }
  const days = Array.from({ length: routine ? 14 : 7 }, (_, index): TrainingHomeWeekDay => {
    const date = new Date(monday)
    date.setDate(monday.getDate() + index)
    const completed = completedDays.get(date.getTime())
    const base = {
      date,
      weekday: shortWeekdayFormatter.format(date),
      isToday: sameDay(date, today),
      isSelected: sameDay(date, selectedDate),
      completed: !!completed,
    }

    if (!routine) return { ...base, kind: 'setup' }

    const patternIndex = routinePatternIndex(routine.startDate, routine.pattern.length, date)
    if (patternIndex < 0) return { ...base, kind: 'before-routine' }

    const pattern = routine.pattern[patternIndex]
    if (!pattern) return { ...base, kind: 'unplanned' }
    if (pattern.dayType === 'REST') return { ...base, kind: 'rest' }

    const workout = pattern.workoutId ? workoutById.get(pattern.workoutId) : undefined
    return workout
      ? { ...base, kind: 'scheduled', workout, completed: completed?.has(workout.id) ?? false }
      : { ...base, kind: 'unavailable', workoutId: pattern.workoutId }
  })

  return routine
    ? { kind: 'cycle', routineName: routine.name, weekRange, days }
    : { kind: 'setup', weekRange, days }
}

function getSetupWeekDays(today: Date, selectedDate: Date): TrainingHomeWeekDay[] {
  const monday = startOfWeek(today)
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(monday)
    date.setDate(monday.getDate() + index)
    return {
      date,
      weekday: shortWeekdayFormatter.format(date),
      isToday: sameDay(date, today),
      isSelected: sameDay(date, selectedDate),
      kind: 'setup' as const,
    }
  })
}

function getSelectedSession(day: TrainingHomeWeekDay | undefined): TrainingHomeSession | null {
  if (!day || day.kind === 'setup') return null
  switch (day.kind) {
    case 'scheduled':
      return { kind: 'scheduled', date: day.date, workout: day.workout }
    case 'unavailable':
      return { kind: 'unavailable', date: day.date, workoutId: day.workoutId }
    case 'rest':
      return { kind: 'rest', date: day.date }
    case 'before-routine':
      return { kind: 'before-routine', date: day.date }
    case 'unplanned':
      return { kind: 'unplanned', date: day.date }
    default: {
      const exhaustive: never = day
      return exhaustive
    }
  }
}

export function useTrainingHomeController() {
  const router = useRouter()
  const {
    activeRoutine,
    loading: activeRoutineLoading,
    error: activeRoutineError,
    refetch: refetchActiveRoutine,
  } = useActiveRoutine()
  const {
    routines,
    loading: routinesLoading,
    error: routinesError,
    refetch: refetchRoutines,
  } = useRoutines()
  const {
    workouts,
    loading: workoutsLoading,
    error: workoutsError,
    refetch: refetchWorkouts,
  } = useWorkouts()
  const {
    workoutRecords,
    loading: recordsLoading,
    error: recordsError,
    refetch: refetchRecords,
  } = useWorkoutRecords()
  const workoutActions = useWorkoutManagement()
  const [selectedDate, setSelectedDate] = useState(() => new Date())
  const today = new Date()
  const setupLoading = activeRoutineLoading || routinesLoading || workoutsLoading
  const setupError = activeRoutineError || routinesError || workoutsError
  const hasWorkouts = workouts.length > 0
  const canShowPlan = !setupLoading && !setupError && hasWorkouts && !!activeRoutine
  const weekPlan = getWeekPlan({
    routine: canShowPlan ? activeRoutine : null,
    workouts,
    selectedDate,
    today,
    records: recordsLoading || recordsError ? null : workoutRecords,
  })

  const openWorkout = (workoutId: string) => {
    router.push({ pathname: '/workouts/[id]', params: { id: workoutId } })
  }
  const browseWorkouts = () => router.push('/(tabs)/(workouts)')
  const manageRoutines = () => router.push('/(tabs)/(workouts)/routines')

  const retry = async () => {
    await Promise.all([
      refetchActiveRoutine(),
      refetchRoutines(),
      refetchWorkouts(),
      refetchRecords(),
    ])
  }

  let state: TrainingHomeState
  if (setupLoading) {
    state = { kind: 'loading' }
  } else if (setupError) {
    state = { kind: 'error', message: setupError }
  } else if (!hasWorkouts || !activeRoutine || weekPlan.kind === 'setup') {
    const setup: TrainingHomeSetup = !hasWorkouts
      ? {
          kind: 'first-workout',
          title: 'Your first workout',
          description:
            'Give it a name and choose your exercises. You can adjust sets and reps later.',
          actionLabel: 'Create workout',
          onAction: () => router.push('/workouts/new'),
        }
      : routines.length === 0
        ? {
            kind: 'create-routine',
            title: 'Set up your routine',
            description: 'Your workouts are ready. Create a routine to plan your training.',
            actionLabel: 'Create routine',
            onAction: () => router.push('/routines/new'),
          }
        : {
            kind: 'choose-routine',
            title: 'Choose an active routine',
            description: 'Select a routine to see your plan for today and this week.',
            actionLabel: 'Manage routines',
            onAction: manageRoutines,
          }
    state = {
      kind: 'setup',
      setup,
      weekPlan: {
        kind: 'setup',
        weekRange: weekPlan.weekRange,
        days: weekPlan.kind === 'setup' ? weekPlan.days : getSetupWeekDays(today, selectedDate),
      },
    }
  } else {
    const selectedDay =
      weekPlan.kind === 'cycle'
        ? weekPlan.days.find((day) => sameDay(day.date, selectedDate))
        : undefined
    state = {
      kind: 'plan',
      weekPlan,
      selectedSession: getSelectedSession(selectedDay),
    }
  }

  const scheduledDays =
    weekPlan.kind === 'cycle'
      ? weekPlan.days.slice(0, 7).filter((day) => day.kind === 'scheduled')
      : []
  const runningWorkout = workoutActions.runningWorkoutId
    ? workouts.find((workout) => workout.id === workoutActions.runningWorkoutId)
    : undefined
  return {
    state,
    weeklyProgress:
      scheduledDays.length && !recordsLoading && !recordsError
        ? `${scheduledDays.filter((day) => day.completed).length} of ${scheduledDays.length} done`
        : null,
    runningWorkout,
    quickWorkout:
      runningWorkout ?? workouts.find((workout) => workout.workoutTemplate?.exercises?.length > 0),
    todayLabel: `${weekdayFormatter.format(today)}, ${dayMonthFormatter.format(today)}`,
    selectedDate,
    selectDate: setSelectedDate,
    retry,
    openWorkout,
    openCompletedRecord: (record: WorkoutRecord) =>
      router.push({
        pathname: '/(tabs)/(history)/record/[id]',
        params: { id: record.id || `${record.workoutId}-${record.createdAt}` },
      }),
    resumeWorkout: () => router.push('/workouts/session'),
    recordsError,
    retryRecords: refetchRecords,
    startWorkout: workoutActions.startWorkout,
    isWorkoutRunning: workoutActions.isWorkoutRunning(),
    browseWorkouts,
    manageRoutines,
  }
}
