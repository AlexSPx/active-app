// Centralized date utilities used across the app

// Calendar helpers
export function startOfWeek(date: Date): Date {
  const d = new Date(date)
  const day = d.getDay() // 0 (Sun) - 6 (Sat)
  const mondayIndexed = (day + 6) % 7
  d.setDate(d.getDate() - mondayIndexed)
  d.setHours(0, 0, 0, 0)
  return d
}

export type DayCell = {
  date: Date
  inCurrentMonth: boolean
  isToday: boolean
  isSelected: boolean
}

export function endOfWeek(date: Date): Date {
  const s = startOfWeek(date)
  const e = new Date(s)
  e.setDate(s.getDate() + 6)
  e.setHours(23, 59, 59, 999)
  return e
}

export function startOfMonth(date: Date): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), 1)
  d.setHours(0, 0, 0, 0)
  return d
}

export function endOfMonth(date: Date): Date {
  const d = new Date(date.getFullYear(), date.getMonth() + 1, 0)
  d.setHours(23, 59, 59, 999)
  return d
}

export function addMonths(date: Date, months: number): Date {
  const d = new Date(date)
  d.setMonth(d.getMonth() + months)
  return d
}

export function sameDay(a: Date, b: Date) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  )
}

const monthYearFormatter = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' })
const shortMonthDayFormatter = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: '2-digit',
})

export function formatMonthYear(date: Date) {
  return monthYearFormatter.format(date)
}

export function formatWeekRange(date: Date) {
  const s = startOfWeek(date)
  const e = endOfWeek(date)
  const sameMonth = s.getMonth() === e.getMonth()
  const sLabel = shortMonthDayFormatter.format(s)
  const eLabel = sameMonth
    ? e.getDate().toString().padStart(2, '0')
    : shortMonthDayFormatter.format(e)
  const year = e.getFullYear()
  return `${sLabel} - ${eLabel} ${year}`
}

export function toISODate(d: Date) {
  const y = d.getFullYear()
  const m = (d.getMonth() + 1).toString().padStart(2, '0')
  const dd = d.getDate().toString().padStart(2, '0')
  return `${y}-${m}-${dd}`
}

export function generateCalendar(dateInMonth: Date, selected: Date | null): DayCell[] {
  const firstOfMonth = startOfMonth(dateInMonth)
  const lastOfMonth = endOfMonth(dateInMonth)
  const firstGridDay = startOfWeek(firstOfMonth)
  const lastGridDay = endOfWeek(lastOfMonth)

  const days: DayCell[] = []
  const today = new Date()
  for (let d = new Date(firstGridDay); d <= lastGridDay; d.setDate(d.getDate() + 1)) {
    days.push({
      date: new Date(d),
      inCurrentMonth: d.getMonth() === dateInMonth.getMonth(),
      isToday: sameDay(d, today),
      isSelected: selected ? sameDay(d, selected) : false,
    })
  }
  return days
}

// Generic app date formatting
export const formatDate = (dateString: string, format: 'short' | 'long' = 'short') => {
  const date = new Date(dateString)

  if (format === 'long') {
    return date.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    })
  }

  return date.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  })
}

export const getCurrentDate = () => {
  return new Date().toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  })
}

// Parse a server datetime that is in UTC (+00:00). If the string lacks a timezone
// suffix, treat it as UTC rather than local. Returns a Date representing that
// instant so toLocale* renders in the user's current timezone.
export function parseServerUtcDate(input: string | Date): Date {
  if (input instanceof Date) return new Date(input)
  const str = String(input)
  if (/Z$/i.test(str) || /[+-]\d{2}:?\d{2}$/.test(str)) return new Date(str)
  const [dPart, tPart = '00:00:00'] = str.split('T')
  const [y, m, d] = dPart.split('-').map((v) => parseInt(v, 10))
  const [hhRaw = '0', mmRaw = '0', ssMsRaw = '0'] = tPart.split(':')
  const hh = parseInt(hhRaw, 10) || 0
  const mm = parseInt(mmRaw, 10) || 0
  const [ssRaw = '0', msRaw = '0'] = ssMsRaw.split('.')
  const ss = parseInt(ssRaw, 10) || 0
  const ms = parseInt(msRaw, 10) || 0
  const utcMillis = Date.UTC(y || 0, (m || 1) - 1, d || 1, hh, mm, ss, ms)
  return new Date(utcMillis)
}

export function parseLocalDate(input: string): Date {
  const [y, m, d] = input.split('-').map((v) => parseInt(v, 10))
  return new Date(y, m - 1, d)
}

// Given a routine creation date (ISO string) and a target date, compute the
// pattern index (0-based) for that date. This anchors pattern[0] to the
// created date so routines don't always start on Sunday.
export function routinePatternIndex(
  startDateIso: string | undefined,
  patternLength: number,
  targetDate: Date
) {
  if (!startDateIso || !patternLength || patternLength <= 0) return 0
  try {
    // Treat startDate as a local date (YYYY-MM-DD) regardless of time component
    const datePart = startDateIso.split('T')[0]
    const created = parseLocalDate(datePart)

    // Normalize target to local midnight
    const b = new Date(targetDate.getFullYear(), targetDate.getMonth(), targetDate.getDate())

    if (b.getTime() < created.getTime()) return -1

    const msPerDay = 24 * 60 * 60 * 1000
    // Calendar days stay the same length when daylight-saving offsets change.
    const diff =
      (Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) -
        Date.UTC(created.getFullYear(), created.getMonth(), created.getDate())) /
      msPerDay
    const idx = ((diff % patternLength) + patternLength) % patternLength
    return idx
  } catch (e) {
    return 0
  }
}
