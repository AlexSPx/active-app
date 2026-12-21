import { localProgression } from '../exercises/hooks/useExerciseProgression'
import type { WorkoutRecord } from '../../types/api'
import { parseServerUtcDate, startOfWeek } from '../../utils/date'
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

export interface SessionFinishStat {
  label: string
  value: string
}

export interface SessionFinishCardModel {
  workoutTitle: string
  dateLabel: string
  summaryLine: string
  durationSeconds: number
  totalSets: number
  totalVolumeKg: number
  heroLabel: string
  heroValue: string
  heroUnit: string
  heroDelta: string | null
  tracePoints: number[]
  stats: readonly [SessionFinishStat, SessionFinishStat, SessionFinishStat]
  records: SessionFinishRecordRow[]
  hasPr: boolean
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

export const CARD_PALETTES: Record<
  ShareCardStyle,
  {
    background: string
    ink: string
    sub: string
    trace: string
    accent: string
    shadow: boolean
  }
> = {
  photo: {
    background: '#141318',
    ink: '#ffffff',
    sub: 'rgba(255, 255, 255, 0.78)',
    trace: '#ffffff',
    accent: '#a6ebd2',
    shadow: true,
  },
  transparent: {
    background: 'transparent',
    ink: '#ffffff',
    sub: 'rgba(255, 255, 255, 0.78)',
    trace: '#ffffff',
    accent: '#a6ebd2',
    shadow: true,
  },
  plum: {
    background: '#2d2235',
    ink: '#faf5fc',
    sub: 'rgba(235, 222, 246, 0.62)',
    trace: '#e2cdf8',
    accent: '#99e3c8',
    shadow: false,
  },
  mint: {
    background: '#d2ebe2',
    ink: '#173a32',
    sub: 'rgba(23, 58, 50, 0.62)',
    trace: '#173a32',
    accent: '#14634c',
    shadow: false,
  },
}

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
  priorMaxKg: number
  tracePoints: number[]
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
      const trace = (fullProg?.oneRmProgression.map((point) => point.value) ?? [oneRmValue]).slice(
        -8
      )
      bestByKey.set(`1RM:${dedupeKey}`, {
        key: `1RM:${dedupeKey}`,
        type: '1RM',
        exerciseName: exercise.exerciseName,
        valueKg: oneRmValue,
        deltaKg,
        priorMaxKg: priorMaxOneRm,
        tracePoints: trace,
      })
    }

    const currentVol = fullProg?.volumeProgression.at(-1)?.value ?? 0
    const priorMaxVol = priorProg?.personalRecords.volume ?? 0
    const serverVol = serverByKey.get(`VOLUME:${normalizeName(exercise.exerciseName)}`)
    const volValue = Math.max(currentVol, serverVol?.value ?? 0)

    if (volValue > 0 && (serverVol || (priorMaxVol > 0 && volValue > priorMaxVol))) {
      const deltaKg = priorMaxVol > 0 ? Math.max(0, Math.round(volValue - priorMaxVol)) : 0
      const trace = (fullProg?.volumeProgression.map((point) => point.value) ?? [volValue]).slice(
        -8
      )
      bestByKey.set(`VOLUME:${dedupeKey}`, {
        key: `VOLUME:${dedupeKey}`,
        type: 'VOLUME',
        exerciseName: exercise.exerciseName,
        valueKg: volValue,
        deltaKg,
        priorMaxKg: priorMaxVol,
        tracePoints: trace,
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

  const summaryParts = [
    formatDurationSummary(durationSeconds),
    `${totalSets} ${totalSets === 1 ? 'set' : 'sets'}`,
  ]
  if (totalVolumeKg > 0) {
    summaryParts.push(`${formatLoadNumber(totalVolumeKg, unit, 0)} ${unit}`)
  }
  const summaryLine = summaryParts.join(' · ')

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

  const weekStart = Number.isFinite(createdTime) ? startOfWeek(createdDate).getTime() : null
  const weekSessionsCount =
    weekStart === null
      ? 1
      : recordsUpToCurrent.filter((item) => {
          const t = parseServerUtcDate(item.createdAt).getTime()
          return Number.isFinite(t) && t >= weekStart && t <= createdTime
        }).length

  const prs = detectSessionPrs(record, priorRecords, recordsUpToCurrent, serverAchievements)

  if (prs.length > 0) {
    const heroPr = prs[0]
    const precision = heroPr.type === '1RM' ? 1 : 0
    const heroValue = formatLoadNumber(heroPr.valueKg, unit, precision)
    const heroDelta =
      heroPr.deltaKg > 0
        ? `+${formatLoadNumber(heroPr.deltaKg, unit, precision)} ${unit} new PR`
        : heroPr.type === '1RM'
          ? 'New 1RM PR'
          : 'New volume PR'

    const stats: readonly [SessionFinishStat, SessionFinishStat, SessionFinishStat] = [
      totalVolumeKg > 0
        ? { label: 'Volume', value: `${formatLoadNumber(totalVolumeKg, unit, 0)} ${unit}` }
        : { label: 'This week', value: `${weekSessionsCount} / wk` },
      { label: 'Sets', value: String(totalSets) },
      { label: 'Time', value: formatDurationStat(durationSeconds) },
    ]

    const records: SessionFinishRecordRow[] = prs.slice(0, 3).map((pr) => {
      const p = pr.type === '1RM' ? 1 : 0
      return {
        id: pr.key,
        name: pr.exerciseName,
        kind: pr.type === '1RM' ? 'Est. 1RM PR' : 'Volume PR',
        value: `${formatLoadNumber(pr.valueKg, unit, p)} ${unit}`,
        delta: pr.deltaKg > 0 ? `+${formatLoadNumber(pr.deltaKg, unit, p)}` : undefined,
      }
    })

    return {
      workoutTitle: record.workoutTitle || 'Workout',
      dateLabel,
      summaryLine,
      durationSeconds,
      totalSets,
      totalVolumeKg,
      heroLabel: `${heroPr.exerciseName} · ${heroPr.type === '1RM' ? 'Est. 1RM' : 'Volume'}`,
      heroValue,
      heroUnit: unit,
      heroDelta,
      tracePoints: heroPr.tracePoints,
      stats,
      records,
      hasPr: true,
    }
  }

  // Progress-only mode (strength volume trend or cardio/session duration)
  if (totalVolumeKg > 0) {
    const sameWorkoutVolumes = record.workoutId
      ? priorRecords
          .filter((item) => item.workoutId === record.workoutId)
          .map((item) => computeVolumeForRecord(item))
          .filter((vol) => vol > 0)
      : []

    const priorVolumes =
      sameWorkoutVolumes.length > 0
        ? sameWorkoutVolumes
        : priorRecords.map((item) => computeVolumeForRecord(item)).filter((vol) => vol > 0)

    const tracePoints = [...priorVolumes.slice(-7), totalVolumeKg]
    const prevVolume = priorVolumes.at(-1)
    let pctDelta: number | null = null
    if (prevVolume && prevVolume > 0) {
      pctDelta = Math.round(((totalVolumeKg - prevVolume) / prevVolume) * 100)
    }

    let upStreak = 0
    for (let i = tracePoints.length - 1; i > 0; i--) {
      if (tracePoints[i] > tracePoints[i - 1]) upStreak += 1
      else break
    }

    const heroDelta =
      pctDelta === null
        ? `${totalSets} ${totalSets === 1 ? 'set' : 'sets'} completed`
        : pctDelta > 0
          ? `+${pctDelta}% vs last session`
          : pctDelta < 0
            ? `${pctDelta}% vs last session`
            : 'Matched last session'

    const deltaShort =
      pctDelta === null ? undefined : pctDelta > 0 ? `+${pctDelta}%` : `${pctDelta}%`

    const volumeValue = `${formatLoadNumber(totalVolumeKg, unit, 0)} ${unit}`
    const records: SessionFinishRecordRow[] = [
      {
        id: 'session-volume',
        name: 'Total volume',
        kind:
          upStreak >= 2
            ? `Up ${upStreak + 1} sessions in a row`
            : pctDelta !== null
              ? 'vs last session'
              : 'Session total',
        value: volumeValue,
        delta: deltaShort,
      },
      {
        id: 'weekly-rhythm',
        name: 'This week',
        kind: record.workoutTitle || 'Training rhythm',
        value: `${weekSessionsCount} ${weekSessionsCount === 1 ? 'session' : 'sessions'}`,
      },
    ]

    return {
      workoutTitle: record.workoutTitle || 'Workout',
      dateLabel,
      summaryLine,
      durationSeconds,
      totalSets,
      totalVolumeKg,
      heroLabel: 'Session Volume',
      heroValue: formatLoadNumber(totalVolumeKg, unit, 0),
      heroUnit: unit,
      heroDelta,
      tracePoints,
      stats: [
        { label: 'This week', value: `${weekSessionsCount} / wk` },
        { label: 'Sets', value: String(totalSets) },
        { label: 'Time', value: formatDurationStat(durationSeconds) },
      ],
      records,
      hasPr: false,
    }
  }

  // Cardio or bodyweight-only session (no lifted volume)
  const priorDurations = priorRecords
    .map((item) => getRecordDurationSeconds(item))
    .filter((secs) => secs > 0)
  const useDurationHero = durationSeconds > 0
  const tracePoints = useDurationHero
    ? [...priorDurations.slice(-7), durationSeconds]
    : [...priorRecords.map((item) => countSetsForRecord(item)).slice(-7), totalSets]

  const records: SessionFinishRecordRow[] = [
    {
      id: 'weekly-rhythm',
      name: 'This week',
      kind: record.workoutTitle || 'Training rhythm',
      value: `${weekSessionsCount} ${weekSessionsCount === 1 ? 'session' : 'sessions'}`,
    },
  ]

  return {
    workoutTitle: record.workoutTitle || 'Workout',
    dateLabel,
    summaryLine,
    durationSeconds,
    totalSets,
    totalVolumeKg,
    heroLabel: useDurationHero ? 'Session Time' : 'Completed Sets',
    heroValue: useDurationHero ? formatDurationStat(durationSeconds) : String(totalSets),
    heroUnit: useDurationHero ? '' : totalSets === 1 ? 'set' : 'sets',
    heroDelta: `${totalSets} ${totalSets === 1 ? 'set' : 'sets'} completed`,
    tracePoints,
    stats: [
      { label: 'Exercises', value: String(record.exerciseRecords.length) },
      { label: 'Sets', value: String(totalSets) },
      { label: 'Time', value: formatDurationStat(durationSeconds) },
    ],
    records,
    hasPr: false,
  }
}

export interface SmoothTraceGeometry {
  path: string
  startPoint: readonly [number, number] | null
  endPoint: readonly [number, number] | null
  coords: readonly (readonly [number, number])[]
}

/**
 * Compute a single smooth Catmull-Rom cubic Bezier progression trace matching the Strava-style card.
 */
export function buildSmoothTraceGeometry(
  points: readonly number[],
  width: number,
  height: number,
  padX = 6,
  padY = 8
): SmoothTraceGeometry {
  const valid = points.filter((v) => Number.isFinite(v))
  if (valid.length === 0) {
    return { path: '', startPoint: null, endPoint: null, coords: [] }
  }

  if (valid.length === 1) {
    const midY = height / 2
    const startPoint: readonly [number, number] = [padX, midY]
    const endPoint: readonly [number, number] = [width - padX, midY]
    return {
      path: `M ${startPoint[0].toFixed(1)} ${startPoint[1].toFixed(1)} L ${endPoint[0].toFixed(1)} ${endPoint[1].toFixed(1)}`,
      startPoint,
      endPoint,
      coords: [startPoint, endPoint],
    }
  }

  const min = Math.min(...valid)
  const max = Math.max(...valid)
  const span = Math.max(1e-6, max - min)
  const flat = max === min

  const coords: (readonly [number, number])[] = valid.map((value, index) => {
    const x = padX + (index / (valid.length - 1)) * (width - padX * 2)
    const y = flat
      ? height / 2
      : padY + (height - padY * 2) - ((value - min) / span) * (height - padY * 2)
    return [x, y] as const
  })

  let path = `M ${coords[0][0].toFixed(1)} ${coords[0][1].toFixed(1)}`
  for (let i = 0; i < coords.length - 1; i++) {
    const p0 = coords[Math.max(0, i - 1)]
    const p1 = coords[i]
    const p2 = coords[i + 1]
    const p3 = coords[Math.min(coords.length - 1, i + 2)]
    const cp1x = p1[0] + (p2[0] - p0[0]) / 6
    const cp1y = p1[1] + (p2[1] - p0[1]) / 6
    const cp2x = p2[0] - (p3[0] - p1[0]) / 6
    const cp2y = p2[1] - (p3[1] - p1[1]) / 6
    path += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`
  }

  return {
    path,
    startPoint: coords[0],
    endPoint: coords[coords.length - 1],
    coords,
  }
}
