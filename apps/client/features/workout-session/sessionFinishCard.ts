import { localProgression } from '../exercises/hooks/useExerciseProgression'
import type { WorkoutRecord } from '../../types/api'
import { parseServerUtcDate } from '../../utils/date'
import { displayLoad, type LoadUnit } from '../../utils/load'
import {
  computeCardioDurationForRecord,
  computeVolumeForRecord,
  countSetsForRecord,
  formatSeconds,
} from '../../utils/workoutUtils'

export type ShareCardStyle = 'photo' | 'transparent' | 'plum' | 'mint'

export interface SessionFinishAchievement {
  type: '1RM' | 'VOLUME'
  value: number
  exercise: string
  setIndex?: number | null
}

export interface SessionFinishRecordRow {
  id: string
  name: string
  kind: string
  value: string
  delta?: string
}

export interface SessionFinishCardModel {
  workoutTitle: string
  dateLabel: string
  duration: string
  totalSets: number
  exerciseCount: number
  volume: string | null
  unit: LoadUnit
  records: SessionFinishRecordRow[]
}

export interface CardScene {
  name: string
  a: string
  b: string
  c: string
  accent: string
  cx: string
  cy: string
}

export const CARD_SCENES: readonly CardScene[] = [
  {
    name: 'Evening gym',
    a: '#61576e',
    b: '#25222c',
    c: '#0e0d12',
    accent: '#365e53',
    cx: '78%',
    cy: '18%',
  },
  {
    name: 'Warm iron',
    a: '#7a5846',
    b: '#2a201d',
    c: '#100c0b',
    accent: '#543b4e',
    cx: '26%',
    cy: '22%',
  },
  {
    name: 'Morning light',
    a: '#536878',
    b: '#222b33',
    c: '#0e1216',
    accent: '#3c5a52',
    cx: '72%',
    cy: '14%',
  },
] as const

export const CARD_PALETTES = {
  plum: { background: '#32243f', ink: '#faf4ff', accent: '#bbefd9', disc: '#533d69' },
  mint: { background: '#ceefe1', ink: '#133e37', accent: '#22564a', disc: '#a4dac5' },
  photo: { background: '#141318', ink: '#ffffff', accent: '#bcf4df', disc: null },
  transparent: { background: 'transparent', ink: '#ffffff', accent: '#bcf4df', disc: null },
} as const

const shortMonthDayFormatter = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
})

function formatLoadNumber(kg: number, unit: LoadUnit, precision: number): string {
  return displayLoad(kg, unit, precision).toLocaleString('en-US')
}

export function formatDurationStat(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds || 0))
  if (safe < 600) return formatSeconds(safe)
  const h = Math.floor(safe / 3600)
  const m = Math.round((safe % 3600) / 60)
  if (h > 0) return m > 0 ? `${h}h ${m}m` : `${h}h`
  return `${m}m`
}

export function formatDurationSummary(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds || 0))
  if (safe < 600) return formatSeconds(safe)
  const h = Math.floor(safe / 3600)
  const m = Math.round((safe % 3600) / 60)
  if (h > 0) return m > 0 ? `${h}h ${m}m` : `${h}h`
  return `${m} min`
}

function getRecordDurationSeconds(record: WorkoutRecord): number {
  if (record.startTime && record.createdAt) {
    const start = parseServerUtcDate(record.startTime)
    const created = parseServerUtcDate(record.createdAt)
    if (Number.isFinite(start.getTime()) && Number.isFinite(created.getTime())) {
      return Math.max(0, Math.floor((created.getTime() - start.getTime()) / 1000))
    }
  }
  return computeCardioDurationForRecord(record)
}

function isSameRecord(candidate: WorkoutRecord, current: WorkoutRecord): boolean {
  if (candidate.id && current.id) return candidate.id === current.id
  return (
    candidate.createdAt === current.createdAt &&
    candidate.workoutTitle === current.workoutTitle &&
    candidate.workoutId === current.workoutId
  )
}

function normalizeName(name: string): string {
  return name.trim().toLowerCase()
}

interface PrCandidate {
  key: string
  type: '1RM' | 'VOLUME'
  exerciseName: string
  valueKg: number
  deltaKg: number
}

function detectSessionPrs(
  record: WorkoutRecord,
  priorRecords: WorkoutRecord[],
  recordsUpToCurrent: WorkoutRecord[],
  serverAchievements: readonly SessionFinishAchievement[]
): PrCandidate[] {
  const serverByKey = new Map<string, SessionFinishAchievement>()
  for (const achievement of serverAchievements) {
    const key = `${achievement.type}:${normalizeName(achievement.exercise)}`
    const existing = serverByKey.get(key)
    if (!existing || achievement.value > existing.value) {
      serverByKey.set(key, achievement)
    }
  }

  const bestByKey = new Map<string, PrCandidate>()
  const seenExerciseKeys = new Set<string>()

  for (const exercise of record.exerciseRecords) {
    const exerciseId = exercise.exerciseId || exercise.exerciseName
    const dedupeKey = exercise.exerciseId
      ? `id:${exercise.exerciseId}`
      : `name:${normalizeName(exercise.exerciseName)}`
    if (seenExerciseKeys.has(dedupeKey)) continue
    seenExerciseKeys.add(dedupeKey)

    const fullProg = localProgression(recordsUpToCurrent, exerciseId, exercise.exerciseName)
    const priorProg = localProgression(priorRecords, exerciseId, exercise.exerciseName)

    const currentOneRm = fullProg?.oneRmProgression.at(-1)?.value ?? 0
    const priorMaxOneRm = priorProg?.personalRecords.oneRm ?? 0
    const serverOneRm = serverByKey.get(`1RM:${normalizeName(exercise.exerciseName)}`)
    const oneRmValue = Math.max(currentOneRm, serverOneRm?.value ?? 0)

    if (oneRmValue > 0 && (serverOneRm || (priorMaxOneRm > 0 && oneRmValue > priorMaxOneRm))) {
      const deltaKg =
        priorMaxOneRm > 0 ? Math.max(0, Number((oneRmValue - priorMaxOneRm).toFixed(1))) : 0
      bestByKey.set(`1RM:${dedupeKey}`, {
        key: `1RM:${dedupeKey}`,
        type: '1RM',
        exerciseName: exercise.exerciseName,
        valueKg: oneRmValue,
        deltaKg,
      })
    }

    const currentVol = fullProg?.volumeProgression.at(-1)?.value ?? 0
    const priorMaxVol = priorProg?.personalRecords.volume ?? 0
    const serverVol = serverByKey.get(`VOLUME:${normalizeName(exercise.exerciseName)}`)
    const volValue = Math.max(currentVol, serverVol?.value ?? 0)

    if (volValue > 0 && (serverVol || (priorMaxVol > 0 && volValue > priorMaxVol))) {
      const deltaKg = priorMaxVol > 0 ? Math.max(0, Math.round(volValue - priorMaxVol)) : 0
      bestByKey.set(`VOLUME:${dedupeKey}`, {
        key: `VOLUME:${dedupeKey}`,
        type: 'VOLUME',
        exerciseName: exercise.exerciseName,
        valueKg: volValue,
        deltaKg,
      })
    }
  }

  return [...bestByKey.values()].sort((a, b) => {
    if (a.type !== b.type) return a.type === '1RM' ? -1 : 1
    if (b.deltaKg !== a.deltaKg) return b.deltaKg - a.deltaKg
    return b.valueKg - a.valueKg
  })
}

export function buildSessionFinishCardModel(input: {
  record: WorkoutRecord
  historyRecords?: readonly WorkoutRecord[]
  serverAchievements?: readonly SessionFinishAchievement[]
  unit: LoadUnit
}): SessionFinishCardModel {
  const { record, historyRecords = [], serverAchievements = [], unit } = input
  const totalSets = countSetsForRecord(record)
  const totalVolumeKg = computeVolumeForRecord(record)
  const durationSeconds = getRecordDurationSeconds(record)
  const createdDate = parseServerUtcDate(record.createdAt)
  const createdTime = createdDate.getTime()
  const dateLabel = Number.isFinite(createdTime) ? shortMonthDayFormatter.format(createdDate) : ''

  const priorRecords = historyRecords
    .filter((candidate) => {
      if (isSameRecord(candidate, record)) return false
      const t = parseServerUtcDate(candidate.createdAt).getTime()
      if (!Number.isFinite(t)) return false
      if (Number.isFinite(createdTime) && t > createdTime) return false
      return true
    })
    .sort(
      (a, b) =>
        parseServerUtcDate(a.createdAt).getTime() - parseServerUtcDate(b.createdAt).getTime()
    )

  const recordsUpToCurrent = [...priorRecords, record]

  const records = detectSessionPrs(
    record,
    priorRecords,
    recordsUpToCurrent,
    serverAchievements
  ).map((pr) => {
    const precision = pr.type === '1RM' ? 1 : 0
    return {
      id: pr.key,
      name: pr.exerciseName,
      kind: pr.type === '1RM' ? 'Est. 1RM' : 'Volume',
      value: `${formatLoadNumber(pr.valueKg, unit, precision)} ${unit}`,
      delta:
        pr.deltaKg > 0 ? `+${formatLoadNumber(pr.deltaKg, unit, precision)} ${unit}` : undefined,
    }
  })
  return {
    workoutTitle: record.workoutTitle || 'Workout',
    dateLabel,
    duration: formatDurationSummary(durationSeconds),
    totalSets,
    exerciseCount: record.exerciseRecords.length,
    volume: totalVolumeKg > 0 ? formatLoadNumber(totalVolumeKg, unit, 0) : null,
    unit,
    records,
  }
}
