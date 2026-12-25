import { filterCoachCatalog, getCoachCatalog } from '../../../features/coach/v2/catalogPool'
import { draftWorkouts, estimateWorkoutSeconds } from '../../../features/coach/v2/workoutSolver'
import type { Draft, UpdateBriefAction } from '../../../features/coach/v2/types'
import type { Program } from './cases'

export const catalog = new Map(getCoachCatalog().map((e) => [e.id, e]))
export const mean = (values: number[]) =>
  values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0
export const weights = {
  goal: 15,
  selection: 15,
  volume: 15,
  balance: 10,
  prescription: 10,
  sequence: 10,
  recovery: 10,
  personalization: 10,
  practicality: 5,
}
export type Dimension = keyof typeof weights
export const dimensions = Object.keys(weights) as Dimension[]
export const weighted = (scores: Record<Dimension, number>) =>
  dimensions.reduce((sum, key) => sum + weights[key] * scores[key], 0)
export function allowed(equipment: UpdateBriefAction['equipment']) {
  return new Set(
    filterCoachCatalog({
      equipment: Array.isArray(equipment) ? ['DUMBBELL'] : (equipment ?? 'full_gym'),
    }).map((e) => e.id)
  )
}
const groups: Record<string, string[]> = {
  chest: ['chest'],
  back: ['lats', 'middle back'],
  quads: ['quadriceps'],
  posterior: ['glutes', 'hamstrings'],
  delts: ['shoulders'],
  triceps: ['triceps'],
  calves: ['calves'],
}
const prescriptions = {
  strength: [1, 6, 120, 300],
  hypertrophy: [5, 20, 45, 210],
  general: [5, 15, 45, 180],
  endurance: [12, 30, 20, 90],
}
export function quality(p: Program, draft: Draft) {
  const days = draftWorkouts(draft)
  const inventory = allowed(p.expected.equipment)
  const direct: Record<string, number> = {},
    indirect: Record<string, number> = {}
  const [low, high, minRest, maxRest] = prescriptions[p.goal]
  const sessions = days.map((day) => {
    const muscles = new Set<string>()
    const items = day.exercises.map((entry) => {
      const ex = catalog.get(entry.catalogId)
      if (!ex) throw Error('Unknown catalog entry ' + entry.catalogId)
      const sets = entry.sets.length
      for (const m of ex.primaryMuscles) {
        direct[m] = (direct[m] ?? 0) + sets
        muscles.add(m)
      }
      for (const m of ex.secondaryMuscles) indirect[m] = (indirect[m] ?? 0) + sets
      const rest = entry.guidance?.restSeconds ?? 0
      const compound = ex.effectiveMechanic === 'COMPOUND'
      const min = low
      const max = p.goal === 'strength' && !compound ? 15 : high
      const repFit = mean(
        entry.sets.map((s) =>
          Number(s.kind === 'strength' && s.repetitions >= min && s.repetitions <= max)
        )
      )
      return {
        name: ex.name,
        pattern: ex.movementPattern,
        compound,
        sets,
        rest,
        reps: entry.sets.map((s) => (s.kind === 'strength' ? s.repetitions : null)),
        repFit,
        prescription: mean([
          Number(sets >= 2 && sets <= 5),
          Number(rest >= minRest && rest <= maxRest),
        ]),
        appropriate:
          inventory.has(ex.id) &&
          ex.coachTier !== 'excluded' &&
          (p.level === 'EXPERT' ||
            (ex.level !== 'EXPERT' && (p.level !== 'BEGINNER' || ex.level === 'BEGINNER'))),
      }
    })
    const patterns = items.map((x) => x.pattern)
    const unique = new Set(day.exercises.map((e) => e.catalogId)).size
    const variety = new Set(patterns).size
    const concentration = Math.max(
      ...patterns.map((pattern) => patterns.filter((v) => v === pattern).length)
    )
    const directSets = items.reduce((sum, x) => sum + x.sets, 0)
    const maxPatternSets = Math.max(
      ...patterns.map((pattern) =>
        items.filter((x) => x.pattern === pattern).reduce((sum, x) => sum + x.sets, 0)
      )
    )
    const seconds = estimateWorkoutSeconds(day)
    const changes = day.exercises.filter(
      (e, i, a) =>
        i && catalog.get(e.catalogId)?.equipment !== catalog.get(a[i - 1].catalogId)?.equipment
    ).length
    const lastCompound = items.map((x) => x.compound).lastIndexOf(true)
    return {
      items,
      muscles: [...muscles],
      seconds,
      changes,
      selection: mean([
        unique / items.length,
        variety / items.length,
        Math.min(1, 2 / concentration),
        Math.min(1, directSets / (2 * maxPatternSets)),
      ]),
      sequence:
        lastCompound < 0
          ? 0
          : mean(items.slice(0, lastCompound + 1).map((x) => Number(x.compound))),
      practicality: mean([
        Number(seconds <= 60 * (p.expected.maxMinutes ?? 60)),
        Number(changes <= 3),
      ]),
    }
  })
  const all = sessions.flatMap((s) => s.items)
  const targets =
    p.expected.focus === 'push'
      ? ['chest', 'delts', 'triceps']
      : p.expected.focus === 'legs'
        ? ['quads', 'posterior', 'calves']
        : ['chest', 'back', 'quads', 'posterior']
  const totals = targets.map((group) =>
    Math.max(...groups[group].map((m) => (direct[m] ?? 0) + 0.5 * (indirect[m] ?? 0)))
  )
  const [floor, ceiling] =
    p.schedule.length === 1
      ? [2, 10]
      : p.level === 'BEGINNER'
        ? [4, 14]
        : p.goal === 'hypertrophy'
          ? [8, 20]
          : [5, 18]
  const overlaps: number[] = []
  if (sessions.length > 1)
    sessions.forEach((s, i) => {
      const next = (i + 1) % sessions.length
      if ((p.schedule[next] - p.schedule[i] + 7) % 7 === 1)
        overlaps.push(
          s.muscles.filter((m) => sessions[next].muscles.includes(m)).length /
            Math.max(1, s.muscles.length)
        )
    })
  const frequency = targets.map(
    (group) => sessions.filter((s) => s.muscles.some((m) => groups[group].includes(m))).length
  )
  const patterns = new Set(all.map((x) => x.pattern))
  const essential =
    p.expected.focus === 'push'
      ? [['horizontal_push'], ['vertical_push']]
      : p.expected.focus === 'legs'
        ? [['squat', 'lunge'], ['hinge']]
        : [
            ['horizontal_push', 'vertical_push'],
            ['horizontal_pull', 'vertical_pull'],
            ['squat', 'lunge'],
            ['hinge'],
          ]
  const coverage = mean(
    essential.map((choices) =>
      Number(choices.some((k) => patterns.has(k as (typeof all)[number]['pattern'])))
    )
  )
  const scores = {
    goal: mean(all.map((x) => x.repFit)),
    selection: mean(sessions.map((s) => s.selection)),
    volume: mean(totals.map((n) => Math.min(1, n / floor, ceiling / Math.max(n, 1)))),
    balance: mean([
      coverage,
      mean(totals.map((n) => Number(n >= 2))),
      Math.min(...totals) / Math.max(1, ...totals),
    ]),
    prescription: mean(all.map((x) => x.prescription)),
    sequence: mean(sessions.map((s) => s.sequence)),
    recovery:
      p.schedule.length === 1
        ? 1
        : mean([1 - mean(overlaps), mean(frequency.map((n) => Math.min(1, n / 2)))]),
    personalization: mean(all.map((x) => Number(x.appropriate))),
    practicality: mean(sessions.map((s) => s.practicality)),
  }
  // A standalone session provides no evidence about weekly recovery.
  const score =
    p.schedule.length === 1
      ? ((weighted(scores) - weights.recovery) * 100) / (100 - weights.recovery)
      : weighted(scores)
  return {
    score,
    scores: { ...scores, recovery: p.schedule.length === 1 ? null : scores.recovery },
    direct,
    indirect,
    targets,
    totals,
    frequency,
    overlaps,
    sessions,
  }
}
