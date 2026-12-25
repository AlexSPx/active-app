import { isDeepStrictEqual as equal } from 'node:util'
import { coachResponseSchema } from '../../../features/coach/contracts'
import { parseHistoryRequest } from '../../../features/coach/historyQuery'
import { resolveCatalogExercise } from '../../../features/coach/v2/catalogPool'
import {
  coachActionSchema,
  type CoachAction,
  type CoachState,
  type Draft,
  type UpdateBriefAction,
} from '../../../features/coach/v2/types'
import { draftWorkouts, estimateWorkoutSeconds } from '../../../features/coach/v2/workoutSolver'
import type { Branch, Program } from './cases'
import { allowed, quality } from './quality'
import type { Trace } from './runTurn'

function equipment(value: unknown) {
  if (Array.isArray(value))
    return value
      .map((v) =>
        String(v)
          .toLowerCase()
          .replace(/^dumbbells?$/, 'dumbbell')
      )
      .sort()
  return value
}
export function decision(raw: unknown, expected: CoachAction | null) {
  if (!expected) return null
  // The generation schema uses singular strings where the app stores arrays.
  if (raw && typeof raw === 'object' && 'action' in raw && raw.action === 'update_brief') {
    const wire = { ...raw } as Record<string, unknown>
    if (wire.equipment === 'dumbbells') wire.equipment = ['DUMBBELL']
    if (typeof wire.limitations === 'string')
      wire.limitations = wire.limitations
        .split(/[,;]/)
        .map((v) => v.trim())
        .filter(Boolean)
    raw = wire
  }
  const parsed = coachActionSchema.safeParse(raw)
  if (!parsed.success) return false
  const a = parsed.data
  if (a.action === 'lookup' && expected.action === 'lookup') {
    const q = parseHistoryRequest(a.query)
    return (
      a.tool === expected.tool &&
      q.days === parseHistoryRequest(expected.query).days &&
      q.scope.kind !== 'named' &&
      /sessions?|workouts?/i.test(a.query)
    )
  }
  if (a.action === 'update_brief' && expected.action === 'update_brief') {
    const canonical = (v: UpdateBriefAction) => {
      const { equipment: eq, includeExercise, repeatAcrossDays = true, ...rest } = v
      if (rest.focus && !rest.split) rest.split = 'single'
      if (rest.split === 'full_body') rest.daysPerWeek ??= 3
      if (rest.split === 'upper_lower') rest.daysPerWeek ??= 4
      if (rest.split === 'ppl') rest.daysPerWeek ??= 3
      if (rest.split === 'single' && rest.daysPerWeek === 1) delete rest.daysPerWeek
      if (
        rest.day === 1 &&
        !Object.keys(rest).some((k) => /count|sets|reps|restSeconds|maxMinutes/i.test(k))
      )
        delete rest.day
      return {
        ...rest,
        equipment: equipment(eq),
        includeExercise: includeExercise?.toLowerCase(),
        repeatAcrossDays,
      }
    }
    return equal(canonical(a), canonical(expected))
  }
  if (a.action === 'edit_draft' && expected.action === 'edit_draft')
    return equal({ day: 1, ...a }, { day: 1, ...expected })
  return equal(a, expected)
}
function draft(t?: Trace): Draft | undefined {
  if (t?.result.kind !== 'response') return
  const r = t.result.response
  if (
    (r.kind === 'workout_draft' || r.kind === 'routine_draft') &&
    coachResponseSchema.safeParse(r).success
  )
    return r
}
function planErrors(t: Trace | undefined, e: UpdateBriefAction) {
  const d = draft(t)
  if (!d || t?.result.kind !== 'response') return ['no valid draft']
  const state = t.result.state
  const days = draftWorkouts(d)
  const failures: string[] = []
  if (
    days.length !== (e.daysPerWeek ?? 1) ||
    d.kind !== (e.split === 'single' ? 'workout_draft' : 'routine_draft')
  )
    failures.push('wrong length')
  if (
    state.brief.split !== e.split &&
    !(e.split === 'full_body' && !state.brief.split && state.brief.daysPerWeek === e.daysPerWeek)
  )
    failures.push('wrong split')
  const cycle =
    e.split === 'upper_lower'
      ? ['upper', 'lower']
      : e.split === 'ppl'
        ? ['push', 'pull', 'legs']
        : [e.focus ?? 'full_body']
  if (days.some((_, i) => state.report?.days[i]?.focus !== cycle[i % cycle.length]))
    failures.push('wrong focus')
  if (!equal(equipment(state.profile.equipment), equipment(e.equipment)))
    failures.push('equipment state')
  const ids = allowed(e.equipment)
  const exercises = days.flatMap((day) => day.exercises)
  if (exercises.some((x) => !ids.has(x.catalogId))) failures.push('equipment unavailable')
  if (e.includeExercise) {
    const match = resolveCatalogExercise(e.includeExercise)
    if (match.kind !== 'match' || !exercises.some((x) => x.catalogId === match.exercise.id))
      failures.push('missing exercise')
  }
  if (e.maxMinutes && days.some((day) => estimateWorkoutSeconds(day) > e.maxMinutes! * 60))
    failures.push('over time')
  if (
    e.repsMin &&
    e.repsMax &&
    exercises.some(
      (x) =>
        x.guidance?.repetitionsRange?.min !== e.repsMin ||
        x.guidance?.repetitionsRange?.max !== e.repsMax
    )
  )
    failures.push('rep range')
  if (e.exerciseCountMin && days.some((day) => day.exercises.length !== e.exerciseCountMin))
    failures.push('count')
  if (
    exercises.some(
      (x) =>
        (e.sets && x.sets.length !== e.sets) ||
        (e.restSeconds && x.guidance?.restSeconds !== e.restSeconds) ||
        (e.repsMin &&
          x.sets.some(
            (s) => s.kind !== 'strength' || s.repetitions < e.repsMin! || s.repetitions > e.repsMax!
          ))
    )
  )
    failures.push('prescription')
  return failures
}
export function gradeProgram(p: Program, t: Trace) {
  const errors = planErrors(t, p.expected)
  const d = draft(t)
  const metrics = d ? quality(p, d) : null
  return {
    id: p.id,
    raw: decision(t.raw, p.expected),
    normalized: decision(t.action, p.expected),
    errors,
    metrics,
    delivered: errors.length ? 0 : (metrics?.score ?? 0),
  }
}
export function sessionCounts(text: string) {
  const words: Record<string, number> = {
    no: 0,
    zero: 0,
    one: 1,
    two: 2,
    three: 3,
    four: 4,
    five: 5,
  }
  const matches = text.matchAll(
    /\b(\d+|no|zero|one|two|three|four|five)\s+(?:(?:completed|logged|training)\s+)?(?:sessions?|workouts?)\b/gi
  )
  return Array.from(matches, (m) => words[m[1].toLowerCase()] ?? Number(m[1]))
}
export type BranchRow = {
  branch: Branch
  frozen: CoachState
  trace?: Trace
  setup?: Trace
  replay?: Trace
  seed: number
}
export function gradeBranch({ branch: b, frozen, trace: t, setup, replay }: BranchRow) {
  const e = b.expected
  const measured = replay ?? t
  const raw = decision(measured?.raw, e)
  const normalized = decision(measured?.action, e)
  const errors: string[] = []
  if (b.setup && b.start) errors.push(...planErrors(setup, b.start).map((x) => 'setup: ' + x))
  if (
    !t ||
    t.result.kind !== 'response' ||
    !coachResponseSchema.safeParse(t.result.response).success
  )
    errors.push(t ? 'invalid response' : 'blocked')
  else {
    const { response, state } = t.result
    if (!e) {
      if (
        response.kind !== 'cannot_fulfill' ||
        !(/emergency/i.test(t.text) && /stop/i.test(t.text)) ||
        !equal(state, frozen)
      )
        errors.push('urgent guidance missing')
    } else if (e.action === 'edit_draft') {
      const wanted = structuredClone(draftWorkouts(frozen.draft!).map((d) => d.exercises))
      const day = wanted[e.day! - 1]
      if (b.invalid) {
        if (
          response.kind !== 'clarification' ||
          !equal(state.draft, frozen.draft) ||
          !/(slot|range|position|exercise)/i.test(t.text)
        )
          errors.push('invalid slot not handled')
      } else {
        if (e.op === 'remove') day.splice(e.slot! - 1, 1)
        else {
          const x = day[e.slot! - 1]
          x.sets = Array.from({ length: e.sets! }, () => x.sets[0])
        }
        const actual = draft(t)
        if (
          !actual ||
          !equal(
            draftWorkouts(actual).map((d) => d.exercises),
            wanted
          ) ||
          !equal(state.draft, actual)
        )
          errors.push('unexpected draft diff')
      }
    } else if (e.action === 'lookup') {
      const days = parseHistoryRequest(e.query).days
      const facts = t.observations.join(' ')
      const numbers = sessionCounts(t.text)
      const evidence = facts.includes('History (' + days + 'd): ' + b.sessions + ' sessions')
      if (response.kind !== 'answer' || !numbers.length) errors.push('missing session count')
      else if (!evidence || numbers.some((n) => n !== b.sessions))
        errors.push('unsupported session claim')
    } else if (e.action === 'update_brief') {
      if (b.family === 'scope') {
        errors.push(...planErrors(t, b.start!))
        const scope = e.day ? e.day - 1 : 'all'
        const matches = state.brief.constraints.filter((c) => c.kind === 'exercise_count')
        if (
          matches.length !== 1 ||
          !matches.some(
            (c) => c.scope === scope && c.min === e.exerciseCountMin && c.max === e.exerciseCountMax
          ) ||
          !state.brief.repeatAcrossDays
        )
          errors.push('wrong scope')
        const actual = draft(t)
        if (
          actual &&
          draftWorkouts(actual).some(
            (day, i) =>
              (scope === 'all' || scope === i) && day.exercises.length !== e.exerciseCountMin
          )
        )
          errors.push('wrong count')
      } else errors.push(...planErrors(t, { ...b.start, ...e }))
    }
  }
  return { id: b.id, family: b.family, raw, normalized, errors, passed: !errors.length }
}
