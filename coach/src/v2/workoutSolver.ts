import { coachResponseSchema, type CoachWorkout } from '../contracts'
import { exerciseCatalog } from '../../../apps/client/lib/exercises/catalog'
import type {
  CoachProfile, CoachState, Constraint, DayFocus, DayReport, DaySlotReport, Draft, Range, SlotRole, SolverReport, SplitKind, TrainingBrief,
} from './types'

/**
 * Minimal exercise shape the solver needs. Raw `exerciseCatalog` entries satisfy it,
 * and so does any curated pool entry exposing the same catalog fields.
 */
export interface SolverExercise {
  id: string
  name: string
  primaryMuscles: readonly string[]
  secondaryMuscles?: readonly string[]
  mechanic?: 'COMPOUND' | 'ISOLATION' | null
  equipment?: string | null
  category?: string | null
  level?: string | null
  force?: string | null
  retired?: boolean
  setupReviewStatus?: string
  tags?: readonly string[]
  /** Extra ranking weight supplied by curated pools; higher is preferred. */
  priority?: number
}

/** Order in which the solver gives up constraints; each step is logged in `report.relaxations`. */
export const RELAXATION_ORDER = ['exercise_count', 'muscle_count', 'slot_role', 'duration'] as const

const DEFAULT_EXERCISE_COUNT = 5
const MAX_EXERCISE_COUNT = 12
const STRENGTH_CATEGORIES = new Set(['STRENGTH', 'POWERLIFTING'])
const UNSAFE_NAMES = /\b(?:pistol|handstand|muscle.?up)\b/i

const id = (key: string) => `local:exercise:${key}`
// Ranked main lifts first, then common staples, so default drafts look like a normal gym program.
const MAIN_LIFTS = [
  'Barbell_Bench_Press_-_Medium_Grip', 'Barbell_Squat', 'Bent_Over_Barbell_Row', 'Romanian_Deadlift', 'Standing_Military_Press',
  'Wide-Grip_Lat_Pulldown', 'Pullups',
].map(id)
const STAPLES = new Set([
  'Incline_Dumbbell_Press', 'Dumbbell_Bench_Press', 'Barbell_Incline_Bench_Press_-_Medium_Grip', 'Seated_Dumbbell_Press', 'Pushups',
  'Seated_Cable_Rows', 'One-Arm_Dumbbell_Row', 'Bent_Over_Two-Dumbbell_Row', 'Dumbbell_Incline_Row', 'Lying_T-Bar_Row', 'Close-Grip_Front_Lat_Pulldown', 'T-Bar_Row_with_Handle', 'Chin-Up',
  'Leg_Press', 'Hack_Squat', 'Dumbbell_Lunges', 'Barbell_Hip_Thrust', 'Goblet_Squat', 'Stiff-Legged_Dumbbell_Deadlift',
  'Dips_-_Triceps_Version', 'Cable_Crossover', 'Dumbbell_Flyes', 'Butterfly', 'Side_Lateral_Raise', 'Reverse_Flyes', 'Face_Pull',
  'Triceps_Pushdown', 'Triceps_Pushdown_-_Rope_Attachment', 'EZ-Bar_Skullcrusher', 'Barbell_Curl', 'Dumbbell_Bicep_Curl',
  'Hammer_Curls', 'EZ-Bar_Curl', 'Preacher_Curl', 'Barbell_Shrug', 'Dumbbell_Shrug', 'Leg_Extensions', 'Lying_Leg_Curls',
  'Seated_Leg_Curl', 'Standing_Calf_Raises', 'Seated_Calf_Raise', 'Barbell_Glute_Bridge',
].map(id))
const EQUIPMENT_RANK: Record<string, number> = {
  BARBELL: 3, DUMBBELL: 3, CABLE: 3, MACHINE: 2, E_Z_CURL_BAR: 2, BODY_ONLY: 1, KETTLEBELLS: 1,
}

type FocusSpec = { title: string; primary: string[]; secondary: string[][] }
export const FOCUS_SPECS: Record<DayFocus, FocusSpec> = {
  push: { title: 'Push', primary: ['chest'], secondary: [['shoulders'], ['triceps']] },
  pull: { title: 'Pull', primary: ['lats', 'middle back'], secondary: [['biceps'], ['traps']] },
  legs: { title: 'Legs', primary: ['quadriceps', 'hamstrings', 'glutes'], secondary: [['calves']] },
  upper: { title: 'Upper', primary: ['chest', 'lats', 'middle back'], secondary: [['shoulders'], ['biceps'], ['triceps']] },
  lower: { title: 'Lower', primary: ['quadriceps', 'hamstrings', 'glutes'], secondary: [['calves'], ['abdominals']] },
  full_body: { title: 'Full Body', primary: ['quadriceps', 'hamstrings', 'glutes', 'chest', 'lats', 'middle back'], secondary: [['shoulders'], ['biceps', 'triceps']] },
}
const SPLIT_CYCLES: Record<SplitKind, DayFocus[]> = {
  single: ['full_body'], ppl: ['push', 'pull', 'legs'], upper_lower: ['upper', 'lower'], full_body: ['full_body'], custom: [],
}
const SPLIT_DAYS: Record<SplitKind, number> = { single: 1, ppl: 3, upper_lower: 4, full_body: 3, custom: 0 }
const SPLIT_TITLES: Record<SplitKind, string> = {
  single: 'Workout', ppl: 'Push/Pull/Legs', upper_lower: 'Upper/Lower', full_body: 'Full Body', custom: 'Custom Split',
}

// ---------------------------------------------------------------------------
// Pool helpers

let defaultPool: SolverExercise[] | undefined
/** Every non-retired strength exercise in the bundled catalog. */
export function defaultSolverPool(): SolverExercise[] {
  return (defaultPool ??= exerciseCatalog.filter(exercise => !exercise.retired && STRENGTH_CATEGORIES.has(exercise.category ?? '')))
}

let catalogById: Map<string, SolverExercise> | undefined
function lookupMap(pool?: readonly SolverExercise[]): Map<string, SolverExercise> {
  catalogById ??= new Map(exerciseCatalog.map(exercise => [exercise.id, exercise as SolverExercise]))
  if (!pool) return catalogById
  const map = new Map(catalogById)
  for (const exercise of pool) map.set(exercise.id, exercise)
  return map
}

export function normalize(value: string): string {
  return value.toLowerCase().replace(/[_-]+/g, ' ').replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim()
}
const singular = (word: string) => word.replace(/(?<=\w{3})s$/, '')

const EQUIPMENT_TERMS: [RegExp, string][] = [
  [/body ?weight|body only|none/, 'BODY_ONLY'], [/dumbbell/, 'DUMBBELL'], [/barbell/, 'BARBELL'], [/kettlebell/, 'KETTLEBELLS'],
  [/band/, 'BANDS'], [/cable|pulley/, 'CABLE'], [/machine/, 'MACHINE'], [/\be ?z\b|curl bar/, 'E_Z_CURL_BAR'],
  [/medicine/, 'MEDICINE_BALL'], [/exercise ball|stability|swiss/, 'EXERCISE_BALL'], [/pull ?up|chin ?up|dip|\bbars?$/, 'OTHER'],
]
function equipmentFilter(equipment: CoachProfile['equipment']): (exercise: SolverExercise) => boolean {
  if (equipment === 'full_gym' || equipment === 'unknown') return () => true
  if (equipment === 'bodyweight') return exercise => exercise.equipment === 'BODY_ONLY'
  const allowed = new Set(['BODY_ONLY'])
  for (const item of equipment) {
    const term = normalize(item)
    allowed.add(EQUIPMENT_TERMS.find(([pattern]) => pattern.test(term))?.[1] ?? item.toUpperCase().replace(/\s+/g, '_'))
  }
  return exercise => !!exercise.equipment && allowed.has(exercise.equipment)
}

export function matchesTag(exercise: SolverExercise, tag: string): boolean {
  const wanted = singular(normalize(tag))
  if (!wanted) return false
  const fields = [...(exercise.tags ?? []), exercise.equipment ?? '', exercise.mechanic ?? '', exercise.force ?? '', ...exercise.primaryMuscles]
    .map(field => singular(normalize(field)))
  return fields.includes(wanted) || ` ${normalize(exercise.name)}`.includes(` ${wanted}`)
}

const LIMITATION_TAGS: [RegExp, string[]][] = [
  [/knee/, ['knee_flexion', 'lunge', 'jump', 'impact', 'pistol', 'split squat', 'step up']],
  [/lower back|spine|lumbar/, ['spinal_flexion', 'deadlift', 'good morning', 'bent over']],
  [/shoulder/, ['overhead', 'behind the neck', 'upright row']],
  [/wrist/, ['wrist_extension', 'wrist']],
  [/jump|impact|plyo/, ['impact', 'jump', 'plyo', 'burpee', 'mountain climber']],
]
function limitationBlocks(limitation: string): (exercise: SolverExercise) => boolean {
  const text = normalize(limitation)
  const tags = LIMITATION_TAGS.find(([pattern]) => pattern.test(text))?.[1] ?? []
  return exercise => exercise.primaryMuscles.includes(text) || matchesTag(exercise, text) || tags.some(tag => matchesTag(exercise, tag))
}

function excludedBy(constraint: Extract<Constraint, { kind: 'exclude' }>, exercise: SolverExercise): boolean {
  return (!!constraint.catalogId && exercise.id === constraint.catalogId) ||
    (!!constraint.tag && matchesTag(exercise, constraint.tag)) ||
    (!!constraint.query && findExercise(constraint.query, [exercise]) !== undefined)
}

export function rankExercise(exercise: SolverExercise): number {
  const main = MAIN_LIFTS.indexOf(exercise.id)
  return (exercise.priority ?? 0) +
    (main >= 0 ? 30 - main * 0.1 : STAPLES.has(exercise.id) ? 18 : 0) +
    (exercise.setupReviewStatus === 'reviewed' ? 3 : 0) +
    (exercise.equipment ? EQUIPMENT_RANK[exercise.equipment] ?? -3 : -4) +
    (exercise.level === 'BEGINNER' ? 1 : exercise.level === 'EXPERT' ? -6 : 0) -
    (exercise.primaryMuscles.length - 1)
}

/** Fuzzy catalog lookup by id, name, or name tokens. */
export function findExercise(query: string, pool: readonly SolverExercise[]): SolverExercise | undefined {
  const exact = pool.find(exercise => exercise.id === query)
  if (exact) return exact
  const wanted = normalize(query)
  if (!wanted) return undefined
  const tokens = wanted.split(' ').map(singular)
  const compact = wanted.replace(/ /g, '')
  let best: { exercise: SolverExercise; score: number } | undefined
  for (const exercise of pool) {
    const name = normalize(exercise.name)
    if (name === wanted) return exercise
    const words = name.split(' ').map(singular)
    const allTokens = tokens.every(token => words.some(word => word === token || word.startsWith(token)))
    if (!allTokens && !name.replace(/ /g, '').includes(compact)) continue
    const score = rankExercise(exercise) - 3 * Math.max(0, words.length - tokens.length)
    if (!best || score > best.score || (score === best.score && exercise.id < best.exercise.id)) best = { exercise, score }
  }
  return best?.exercise
}

const FAMILIES: [RegExp, string][] = [
  [/calf/, 'calf'], [/leg extension/, 'knee-extension'], [/leg curl|hamstring curl/, 'knee-flexion'],
  [/military|shoulder press|overhead press|arnold|seated dumbbell press|push press/, 'vertical-press'],
  [/incline.*(?:bench|press)/, 'incline-press'],
  [/decline.*(?:bench|press)|dip/, 'decline-press'],
  [/bench press|chest press|floor press|push ?up/, 'flat-press'],
  [/squat|leg press|lunge|step ?up/, 'squat'], [/deadlift|good morning|hip thrust|glute bridge/, 'hinge'],
  [/pulldown|pull ?up|chin ?up/, 'vertical-pull'], [/row/, 'row'], [/fly|flye|crossover|butterfly/, 'fly'],
  [/front.*raise/, 'front-raise'], [/raise/, 'raise'], [/curl/, 'curl'], [/pushdown|extension|skull|kickback|triceps press/, 'triceps-extension'], [/shrug/, 'shrug'],
]
const ISOLATION_FAMILIES = new Set(['fly', 'curl', 'shrug', 'raise', 'front-raise', 'triceps-extension', 'calf'])
const BEGINNER_HARD_MOVEMENTS = new Set([
  'local:exercise:Pullups',
  'local:exercise:Chin-Up',
  'local:exercise:Dips_-_Triceps_Version',
])
const AXIAL_ROWS = new Set([
  'local:exercise:Bent_Over_Barbell_Row',
  'local:exercise:Bent_Over_Two-Dumbbell_Row',
  'local:exercise:Bent_Over_Two-Dumbbell_Row_With_Palms_In',
])

function fullBodyRegion(exercise: SolverExercise): 'lower' | 'push' | 'pull' | null {
  const m = exercise.primaryMuscles[0]
  if (m === 'quadriceps' || m === 'hamstrings' || m === 'glutes') return 'lower'
  if (m === 'chest') return 'push'
  if (m === 'lats' || m === 'middle back') return 'pull'
  return null
}
function familyOf(exercise: SolverExercise): string {
  const name = normalize(exercise.name)
  return FAMILIES.find(([pattern]) => pattern.test(name))?.[1] ?? name
}

const isUnilateral = (exercise?: SolverExercise) =>
  !!exercise && /\b(?:single|one|alternating)[ -]?(?:arm|leg|side)\b/i.test(exercise.name.replace(/[_-]+/g, ' '))

/** Same estimate as the v1 planner: at least two minutes per set plus transitions. */
export function estimateWorkoutSeconds(workout: CoachWorkout, pool?: readonly SolverExercise[]): number {
  const byId = lookupMap(pool)
  let seconds = (workout.preparation ?? []).reduce((sum, part) => sum + part.durationSeconds, 0)
  workout.exercises.forEach((selection, index) => {
    const sides = isUnilateral(byId.get(selection.catalogId)) ? 2 : 1
    const sets = selection.sets.length
    const work = selection.sets.reduce((sum, set) => sum + (set.kind === 'timed' ? set.durationSeconds : set.repetitions * 3 * sides), 0)
    const rest = Math.max(0, sets - 1) * (selection.guidance?.restSeconds ?? 60)
    const exerciseSeconds = selection.sets.every(set => set.kind === 'timed')
      ? work + rest
      : Math.max(sets * 120, sets * 120 + work - sets * 30 * sides + rest - Math.max(0, sets - 1) * 60)
    seconds += exerciseSeconds + (index > 0 ? 30 : 0)
  })
  return seconds
}

// ---------------------------------------------------------------------------
// Brief interpretation (shared by the solver and save-time validation)

type DaySpec = { focus: DayFocus; occurrence: number; weekday?: number; ref: string; title: string }

function expandDays(brief: TrainingBrief, failures: SolverReport['failures']): DaySpec[] {
  const split = brief.split
  const cycle = split ? SPLIT_CYCLES[split] : ['full_body' as const]
  let days: { focus?: DayFocus; weekday?: number }[]
  if (brief.weekdays?.length) {
    const weekdays = [...new Map(brief.weekdays.map(day => [day.day, day])).values()].sort((a, b) => a.day - b.day)
    days = weekdays.map((day, index) => ({ focus: day.focus ?? cycle[index % Math.max(1, cycle.length)], weekday: day.day }))
  } else if (split === 'custom') {
    days = []
  } else if (split === 'single' || (!split && brief.focus)) {
    days = [{ focus: brief.focus ?? 'full_body' }]
  } else {
    const count = Math.max(1, brief.daysPerWeek ?? (split ? SPLIT_DAYS[split] : 1))
    days = Array.from({ length: count }, (_, index) => ({ focus: cycle[index % cycle.length] }))
  }
  if (!days.length || days.some(day => !day.focus)) {
    failures.push({ rule: 'split', detail: 'custom_split_without_day_focus', suggestion: 'Give each training weekday a focus (push, pull, legs, upper, lower, full_body).' })
    return []
  }
  const totals = new Map<DayFocus, number>()
  for (const day of days) totals.set(day.focus!, (totals.get(day.focus!) ?? 0) + 1)
  const seen = new Map<DayFocus, number>()
  return days.map((day, index) => {
    const focus: DayFocus = day.focus && day.focus in FOCUS_SPECS ? day.focus : 'full_body'
    const occurrence = seen.get(focus) ?? 0
    seen.set(focus, occurrence + 1)
    const suffix = (totals.get(focus) ?? 0) > 1 ? ` ${String.fromCharCode(65 + occurrence)}` : ''
    return { focus, occurrence, weekday: day.weekday, ref: days.length === 1 ? 'workout' : `day-${index + 1}`, title: FOCUS_SPECS[focus].title + suffix }
  })
}

function scopedConstraints(brief: TrainingBrief, dayIndex: number): Constraint[] {
  const applies = (constraint: Constraint) =>
    constraint.kind === 'exclude' ||
    (constraint.scope === 'all' ? brief.repeatAcrossDays || dayIndex === 0 : constraint.scope === dayIndex)
  // Day-specific constraints come last so they override 'all' ones when a single value is resolved.
  const list = brief.constraints.filter(applies)
  return [...list.filter(c => c.kind === 'exclude' || c.scope === 'all'), ...list.filter(c => c.kind !== 'exclude' && c.scope !== 'all')]
}

function lastOf<K extends Constraint['kind']>(constraints: Constraint[], kind: K, match: (c: Extract<Constraint, { kind: K }>) => boolean = () => true) {
  return constraints.filter((c): c is Extract<Constraint, { kind: K }> => c.kind === kind && match(c as Extract<Constraint, { kind: K }>)).at(-1)
}

type Group = { key: string; muscles: string[]; min: number; max: number; explicit: boolean; primary: boolean }

function dayGroups(focus: DayFocus, constraints: Constraint[]): Group[] {
  const spec = FOCUS_SPECS[focus]
  const primary = lastOf(constraints, 'muscle_count', c => c.target === 'day_primary')
  const secondary = lastOf(constraints, 'muscle_count', c => c.target === 'day_secondary')
  const groups: Group[] = [
    { key: 'primary', muscles: [...spec.primary], min: primary?.min ?? 1, max: primary?.max ?? Infinity, explicit: !!primary, primary: true },
    ...spec.secondary.map(muscles => ({
      key: muscles.join('+'), muscles: [...muscles], min: secondary?.min ?? 0, max: secondary?.max ?? 2, explicit: !!secondary, primary: false,
    })),
  ]
  // A muscle-specific quota overrides its own group or is carved out as a standalone group.
  const specific = new Map<string, Extract<Constraint, { kind: 'muscle_count' }>>()
  for (const c of constraints) if (c.kind === 'muscle_count' && c.target !== 'day_primary' && c.target !== 'day_secondary') specific.set(c.target, c)
  for (const [muscle, c] of specific) {
    const own = groups.find(group => group.muscles.length === 1 && group.muscles[0] === muscle)
    if (own) {
      own.min = c.min ?? own.min
      own.max = c.max ?? own.max
      own.explicit = true
      continue
    }
    for (const group of groups) group.muscles = group.muscles.filter(item => item !== muscle)
    groups.push({ key: muscle, muscles: [muscle], min: c.min ?? 0, max: c.max ?? Infinity, explicit: true, primary: false })
  }
  for (const group of groups) if (group.min > group.max) group.max = group.min
  return groups.filter(group => group.muscles.length)
}

const groupIndexOf = (exercise: SolverExercise, groups: Group[]) =>
  groups.findIndex(group => exercise.primaryMuscles.some(muscle => group.muscles.includes(muscle)))

function resolvePosition(position: 'first' | 'middle' | 'last' | number, n: number): number {
  if (position === 'first') return 0
  if (position === 'middle') return Math.floor(n / 2)
  if (position === 'last') return n - 1
  return Math.min(n - 1, Math.max(0, Math.round(position) - 1))
}

function satisfiesRole(exercise: SolverExercise, role: SlotRole, groups: Group[], target?: string): boolean {
  if (target && !exercise.primaryMuscles.includes(target)) return false
  if (role === 'isolation') return exercise.mechanic === 'ISOLATION'
  if (exercise.mechanic !== 'COMPOUND') return false
  return role === 'secondary_compound' || !!target || groups[groupIndexOf(exercise, groups)]?.primary === true
}

// ---------------------------------------------------------------------------
// Day solving

type Relaxation = SolverReport['relaxations'][number]
type Failure = SolverReport['failures'][number]
type Slot = { group: number; role?: SlotRole; target?: string; exercise?: SolverExercise; kept?: boolean }
type DayContext = {
  day: DaySpec
  index: number
  nextFocus?: DayFocus
  constraints: Constraint[]
  pool: SolverExercise[]
  includes: SolverExercise[]
  prior: string[]
  usedElsewhere: Set<string>
  secondaryMuscleCounts: Map<string, number>
  experience?: CoachProfile['experience']
  preferred: Set<string>
}
type DayAttempt = { slots: Slot[]; groups: Group[]; relaxations: Relaxation[]; failures: Failure[] }

function countRange(context: DayContext, groups: Group[], relaxations: Relaxation[]): { lo: number; hi: number; target: number } {
  const counts = lastOf(context.constraints, 'exercise_count')
  const quotaMin = groups.reduce((sum, group) => sum + group.min, 0)
  const quotaMax = groups.reduce((sum, group) => sum + group.max, 0)
  let lo = Math.max(1, counts?.min ?? 0, quotaMin, context.includes.length)
  let hi = Math.min(counts?.max ?? MAX_EXERCISE_COUNT, quotaMax, MAX_EXERCISE_COUNT)
  if (lo > hi && counts) {
    relaxations.push({ rule: 'exercise_count', reason: `${context.day.ref}: muscle quotas need ${quotaMin}-${quotaMax} exercises; count ${counts.min ?? '-'}-${counts.max ?? '-'} relaxed` })
    lo = Math.max(1, quotaMin, context.includes.length)
    hi = Math.min(quotaMax, MAX_EXERCISE_COUNT)
  }
  if (lo > hi) {
    relaxations.push({ rule: 'muscle_count', reason: `${context.day.ref}: maximum quotas raised to fit ${lo} exercises` })
    hi = lo
  }
  return { lo, hi, target: Math.min(hi, Math.max(lo, counts?.min ?? DEFAULT_EXERCISE_COUNT)) }
}

function allocate(n: number, groups: Group[], dayIndex: number): number[] {
  const counts = groups.map(group => group.min)
  let remaining = n - counts.reduce((sum, value) => sum + value, 0)
  const primaryTarget = Math.min(groups[0].max, Math.max(groups[0].min, Math.ceil(n / 2)))
  while (remaining > 0 && groups[0].primary && counts[0] < primaryTarget) { counts[0]++; remaining-- }
  // Keep the first secondary group (e.g. shoulders on Upper) anchored, and rotate remaining arm/accessory groups across days.
  const secondaryIndices = groups.map((_, index) => index).filter(index => !groups[index].primary)
  const rotatedSecondary = secondaryIndices.length > 2
    ? [
        secondaryIndices[0],
        ...secondaryIndices.slice(1).map((_, i, rest) => rest[(i + dayIndex) % rest.length]),
      ]
    : secondaryIndices.length === 2
      ? secondaryIndices.map((_, i) => secondaryIndices[(i + dayIndex) % secondaryIndices.length])
      : secondaryIndices
  const order = [...groups.map((_, index) => index).filter(index => groups[index].primary), ...rotatedSecondary]
  for (const index of order) {
    if (remaining > 0 && counts[index] < 1 && groups[index].max >= 1) { counts[index]++; remaining-- }
  }
  while (remaining > 0) {
    let progressed = false
    for (const index of order) {
      if (remaining > 0 && counts[index] < groups[index].max) { counts[index]++; remaining--; progressed = true }
    }
    if (!progressed) break
  }
  return counts
}

function solveDay(context: DayContext, n: number, baseRelaxations: Relaxation[]): DayAttempt {
  const relaxations = [...baseRelaxations]
  const failures: Failure[] = []
  const ref = context.day.ref
  const groups = dayGroups(context.day.focus, context.constraints)
  const tokens = allocate(n, groups, context.day.occurrence)
  const slots: (Slot | undefined)[] = Array.from({ length: n }, () => undefined)
  const hasCandidate = (group: number, role: SlotRole) =>
    context.pool.some(exercise => groupIndexOf(exercise, groups) === group && satisfiesRole(exercise, role, groups))

  // 1. Place slot roles at their resolved positions.
  const order: SlotRole[] = ['main_compound', 'secondary_compound', 'isolation']
  const roles = context.constraints
    .filter((c): c is Extract<Constraint, { kind: 'slot_role' }> => c.kind === 'slot_role')
    .reduce((map, c) => map.set(`${c.role}:${c.target ?? ''}`, c), new Map<string, Extract<Constraint, { kind: 'slot_role' }>>())
  for (const role of [...roles.values()].sort((a, b) => order.indexOf(a.role) - order.indexOf(b.role))) {
    const position = resolvePosition(role.position, n)
    if (slots[position]) {
      relaxations.push({ rule: 'slot_role', reason: `${ref}: ${role.role} shares position ${position + 1} with another role` })
      continue
    }
    let group = -1
    if (role.target) {
      group = groups.findIndex(item => item.muscles.includes(role.target!))
      if (group >= 0 && tokens[group] === 0) {
        const donor = groups.findIndex((item, index) => index !== group && tokens[index] > item.min)
        if (donor >= 0) { tokens[donor]--; tokens[group]++ }
        else relaxations.push({ rule: 'muscle_count', reason: `${ref}: extra ${role.target} exercise for ${role.role}` })
      }
    } else {
      const preferred = role.role === 'main_compound'
        ? [0]
        : role.role === 'secondary_compound'
          ? groups.map((_, index) => index)
          : groups.map((_, index) => groups.length - 1 - index)
      group = preferred.find(index => tokens[index] > 0 && hasCandidate(index, role.role)) ??
        preferred.find(index => tokens[index] > 0) ?? -1
      if (role.role === 'main_compound' && group !== 0)
        relaxations.push({ rule: 'muscle_count', reason: `${ref}: main compound placed outside the primary muscle group` })
    }
    if (group >= 0 && tokens[group] > 0) tokens[group]--
    slots[position] = { group, role: role.role, target: role.target }
  }

  // 2. Fill remaining positions with the allocated muscle groups, primary first.
  const queue = tokens.flatMap((count, group) => Array.from({ length: count }, () => group))
  for (let position = 0; position < n; position++) slots[position] ??= { group: queue.shift() ?? 0 }
  const filled = slots as Slot[]

  // 3. Pin explicitly included exercises.
  for (const include of context.includes) {
    if (filled.some(slot => slot.exercise?.id === include.id)) continue
    const group = groupIndexOf(include, groups)
    const open = filled.filter(slot => !slot.exercise)
    const slot = open.find(slot => slot.role && slot.group === group && satisfiesRole(include, slot.role, groups, slot.target)) ??
      open.find(slot => !slot.role && slot.group === group) ??
      [...open].reverse().find(slot => !slot.role)
    if (!slot) {
      failures.push({ day: ref, rule: 'include', detail: `no_open_slot:${include.id}`, suggestion: 'Allow more exercises or remove a slot role.' })
      continue
    }
    if (slot.group !== group) {
      relaxations.push({ rule: 'muscle_count', reason: `${ref}: ${include.name} replaces a ${groups[slot.group]?.key ?? 'day'} slot` })
      slot.group = group
    }
    slot.exercise = include
  }

  // 4. Choose exercises: roles first, then the rest in position order.
  const used = new Set(filled.flatMap(slot => (slot.exercise ? [slot.exercise.id] : [])))
  const middle = Math.floor(n / 2)
  const score = (exercise: SolverExercise, position: number, slot: Slot) => {
    const chosen = filled.flatMap(item => (item.exercise ? [item.exercise] : []))
    const muscle = exercise.primaryMuscles[0]
    const spread = (groups[slot.group]?.muscles.length ?? 0) > 1 ? chosen.filter(item => item.primaryMuscles[0] === muscle).length * 8 : 0
    const fam = familyOf(exercise)
    const familyPenalty = ISOLATION_FAMILIES.has(fam) ? 20 : 18
    const family = chosen.filter(item => familyOf(item) === fam).length * familyPenalty
    // On full-body days, strongly reward covering all three primary regions (lower, push, pull).
    const region = context.day.focus === 'full_body' && groups[slot.group]?.primary ? fullBodyRegion(exercise) : null
    const regionBonus = region && !chosen.some(item => fullBodyRegion(item) === region) ? 25 : 0
    // Alternate secondary muscles (e.g. biceps vs triceps) across multi-day routines.
    const secondaryRepeat =
      slot.group >= 0 && !groups[slot.group]?.primary && (groups[slot.group]?.muscles.length ?? 0) > 1
        ? (context.secondaryMuscleCounts.get(muscle) ?? 0) * 8
        : 0
    // Penalize unassisted pullups/chinups/dips for beginners when machine/cable/dumbbell staples exist.
    const beginnerPenalty = context.experience === 'BEGINNER' && BEGINNER_HARD_MOVEMENTS.has(exercise.id) ? 15 : 0
    // Avoid front raises when a press is already in the workout (anterior delts already stimulated).
    const hasPress = chosen.some(item => ['flat-press', 'incline-press', 'decline-press', 'vertical-press'].includes(familyOf(item)))
    const frontRaisePenalty = fam === 'front-raise' && hasPress ? 10 : 0
    // Favor compound lifts on primary slots so cross-day rotation swaps to another compound rather than an isolation.
    const primaryCompoundBonus =
      !slot.role && slot.group >= 0 && groups[slot.group]?.primary && exercise.mechanic === 'COMPOUND' ? 5 : 0
    // Prefer chest-supported or cable rows when a lower/legs day immediately follows, reducing lower-back fatigue.
    const axialBeforeLegsPenalty =
      (context.nextFocus === 'lower' || context.nextFocus === 'legs') && AXIAL_ROWS.has(exercise.id) ? 14 : 0
    const priorIndex = context.prior.indexOf(exercise.id)
    const prior = priorIndex === position ? 60 : priorIndex >= 0 ? 50 : 0
    const placement = !slot.role && ((exercise.mechanic === 'COMPOUND' && position < middle) || (exercise.mechanic === 'ISOLATION' && position > middle)) ? 4 : 0
    return (
      rankExercise(exercise) +
      (context.preferred.has(exercise.id) ? 40 : 0) +
      prior +
      placement +
      regionBonus +
      primaryCompoundBonus -
      spread -
      family -
      secondaryRepeat -
      beginnerPenalty -
      frontRaisePenalty -
      axialBeforeLegsPenalty -
      (context.usedElsewhere.has(exercise.id) ? 14 : 0)
    )
  }
  const positions = filled.map((_, index) => index).sort((a, b) => Number(!filled[a].role) - Number(!filled[b].role) || a - b)
  for (const position of positions) {
    const slot = filled[position]
    if (slot.exercise) continue
    const pick = (group: number | undefined, role: SlotRole | undefined) => {
      let best: { exercise: SolverExercise; score: number } | undefined
      for (const exercise of context.pool) {
        if (used.has(exercise.id)) continue
        const exerciseGroup = groupIndexOf(exercise, groups)
        if (group === undefined ? exerciseGroup < 0 : exerciseGroup !== group) continue
        if (role && !satisfiesRole(exercise, role, groups, slot.target)) continue
        const value = score(exercise, position, slot)
        if (!best || value > best.score || (value === best.score && exercise.id < best.exercise.id)) best = { exercise, score: value }
      }
      return best?.exercise
    }
    let exercise = pick(slot.group < 0 ? undefined : slot.group, slot.role)
    if (!exercise && slot.group >= 0) {
      exercise = pick(undefined, slot.role)
      if (exercise) relaxations.push({ rule: 'muscle_count', reason: `${ref}: no ${slot.role ?? 'available'} exercise for ${groups[slot.group].key}; used ${exercise.primaryMuscles[0]}` })
    }
    if (!exercise && slot.role) {
      exercise = pick(slot.group < 0 ? undefined : slot.group, undefined) ?? pick(undefined, undefined)
      if (exercise) relaxations.push({ rule: 'slot_role', reason: `${ref}: no ${slot.role} candidate at position ${position + 1}` })
    }
    if (!exercise) {
      failures.push({ day: ref, rule: 'pool', detail: `no_candidate:position_${position + 1}`, suggestion: 'Add equipment, remove an exclusion, or allow fewer exercises.' })
      continue
    }
    slot.exercise = exercise
    slot.kept = context.prior.includes(exercise.id)
    used.add(exercise.id)
  }
  // 5. Sequence unlocked slots so compounds always precede isolations (primary compounds first).
  if (!context.prior.length && failures.length === 0) {
    const pinnedIncludeIds = new Set(
      context.constraints
        .filter((c): c is Extract<Constraint, { kind: 'include' }> => c.kind === 'include' && c.position !== undefined)
        .map(c => c.catalogId)
        .filter((cid): cid is string => !!cid)
    )
    const unlockedIndices = filled
      .map((slot, idx) => ({ slot, idx }))
      .filter(({ slot }) => !slot.role && (!slot.exercise || !pinnedIncludeIds.has(slot.exercise.id)))
      .map(({ idx }) => idx)
    const sortedUnlocked = unlockedIndices
      .map(idx => filled[idx])
      .sort((a, b) => {
        const aComp = a.exercise?.mechanic === 'COMPOUND' ? 0 : 1
        const bComp = b.exercise?.mechanic === 'COMPOUND' ? 0 : 1
        if (aComp !== bComp) return aComp - bComp
        const aPrim = a.group >= 0 && groups[a.group]?.primary ? 0 : 1
        const bPrim = b.group >= 0 && groups[b.group]?.primary ? 0 : 1
        if (aPrim !== bPrim) return aPrim - bPrim
        return 0
      })
    unlockedIndices.forEach((idx, i) => {
      filled[idx] = sortedUnlocked[i]
    })
  }
  return { slots: filled, groups, relaxations, failures }
}

type Prescription = { sets: number; reps: Range; restSeconds: number; tier: 'main' | 'compound' | 'accessory' }

function prescribe(
  slots: Slot[],
  constraints: Constraint[],
  level: number,
  experience?: CoachProfile['experience']
): Prescription[] {
  const n = slots.length
  const dayScheme = lastOf(constraints, 'scheme', c => c.slotIndex === undefined)
  const beginner = experience === 'BEGINNER'
  return slots.map((slot, position) => {
    const exercise = slot.exercise!
    const tier = slot.role === 'main_compound' || (!slot.role && position === 0 && exercise.mechanic === 'COMPOUND')
      ? 'main'
      : slot.role === 'secondary_compound' || (slot.role !== 'isolation' && exercise.mechanic === 'COMPOUND')
        ? 'compound'
        : 'accessory'
    // Dose-aware defaults keep total volume appropriate for experience and exercise count.
    let sets = beginner
      ? (tier === 'accessory' ? 2 : 3)
      : tier === 'main' ? (n <= 5 ? 4 : 3) : tier === 'compound' ? (n <= 4 ? 4 : 3) : n <= 5 ? 3 : n <= 7 ? (position >= n - 2 ? 2 : 3) : 2
    const highReps = exercise.primaryMuscles.some(muscle => muscle === 'calves' || muscle === 'abdominals')
    let reps = tier === 'main' ? { min: 6, max: 8 } : tier === 'compound' ? { min: 8, max: 10 } : highReps ? { min: 12, max: 15 } : { min: 10, max: 12 }
    let restSeconds = tier === 'main' ? (n <= 5 ? 150 : 120) : tier === 'compound' ? (n <= 5 ? 120 : 90) : 60
    const slotScheme = lastOf(constraints, 'scheme', c => c.slotIndex === position)
    const setsRange = slotScheme?.sets ?? dayScheme?.sets
    const floor = setsRange?.min ?? 2
    // Duration levels trim accessories first, then compounds, then the main lift, then rest.
    if (level >= 1 && tier === 'accessory') sets--
    if (level >= 2 && tier === 'compound') sets--
    if (level >= 3 && tier === 'main') sets--
    if (level >= 4) restSeconds = tier === 'accessory' ? 45 : 90
    sets = Math.max(floor, Math.min(setsRange?.max ?? 6, sets))
    if (setsRange) sets = Math.max(setsRange.min, Math.min(setsRange.max, sets))
    reps = slotScheme?.reps ?? dayScheme?.reps ?? reps
    restSeconds = slotScheme?.restSeconds ?? dayScheme?.restSeconds ?? restSeconds
    return { sets: Math.max(1, sets), reps, restSeconds, tier }
  })
}

function renderWorkout(day: DaySpec, slots: Slot[], prescriptions: Prescription[], pool: SolverExercise[]): CoachWorkout {
  const workout: CoachWorkout = {
    ref: day.ref,
    title: day.title,
    exercises: slots.map((slot, index) => {
      const { sets, reps, restSeconds } = prescriptions[index]
      const load = slot.exercise!.equipment === 'BODY_ONLY' ? { kind: 'bodyweight' as const } : { kind: 'user_selected' as const }
      return {
        catalogId: slot.exercise!.id,
        sets: Array.from({ length: sets }, () => ({ kind: 'strength' as const, repetitions: reps.max, load })),
        guidance: { restSeconds, repetitionsRange: { min: reps.min, max: reps.max } },
      }
    }),
  }
  workout.schedule = { estimatedSeconds: estimateWorkoutSeconds(workout, pool), transitionSeconds: Math.max(0, slots.length - 1) * 30 }
  return workout
}

function priorWorkouts(draft: Draft | undefined): CoachWorkout[] {
  if (!draft) return []
  if (draft.kind === 'workout_draft') return [draft.workout]
  return orderedWorkouts(draft)
}

function orderedWorkouts(draft: Extract<Draft, { kind: 'routine_draft' }>): CoachWorkout[] {
  const refs = draft.routine.type === 'WEEKLY_COMPLETION'
    ? draft.routine.workoutRefs
    : draft.routine.days.flatMap(day => (day.kind === 'workout' ? [day.workoutRef] : []))
  return refs.flatMap(ref => draft.workouts.filter(workout => workout.ref === ref))
}

export function draftWorkouts(draft: Draft): CoachWorkout[] {
  return draft.kind === 'workout_draft' ? [draft.workout] : orderedWorkouts(draft)
}

function diffDrafts(before: CoachWorkout[], after: CoachWorkout[]): string[] {
  const changes: string[] = []
  if (before.length !== after.length) changes.push(`days: ${before.length} -> ${after.length}`)
  after.forEach((workout, day) => {
    const old = before[day]?.exercises.map(exercise => exercise.catalogId) ?? []
    const next = workout.exercises.map(exercise => exercise.catalogId)
    for (let index = 0; index < Math.max(old.length, next.length); index++) {
      if (old[index] === next[index]) continue
      const at = `${workout.ref}[${index + 1}]`
      changes.push(old[index] && next[index] ? `${at}: ${old[index]} -> ${next[index]}` : old[index] ? `${at}: - ${old[index]}` : `${at}: + ${next[index]}`)
    }
  })
  return changes
}

export function filteredPool(state: CoachState, base: readonly SolverExercise[]): SolverExercise[] {
  const allowed = equipmentFilter(state.profile.equipment)
  const excludes = state.brief.constraints.filter((c): c is Extract<Constraint, { kind: 'exclude' }> => c.kind === 'exclude')
  const limits = state.profile.limitations.map(limitationBlocks)
  const expert = state.profile.experience === 'EXPERT'
  return base.filter(exercise =>
    !exercise.retired && allowed(exercise) && !UNSAFE_NAMES.test(exercise.name) && (expert || exercise.level !== 'EXPERT') &&
    !excludes.some(c => excludedBy(c, exercise)) && !limits.some(blocks => blocks(exercise)))
}

/** Deterministically turn the training brief into a draft. Never produces prose beyond labels. */
export function solveWorkoutBrief(state: CoachState, pool?: SolverExercise[]): { draft?: Draft; report: SolverReport } {
  const relaxations: Relaxation[] = []
  const failures: Failure[] = []
  const finish = (draft?: Draft, days: DayReport[] = [], changes?: string[]) => {
    const ok = !!draft && failures.length === 0
    return { ...(ok ? { draft } : {}), report: { ok, days, relaxations, failures, ...(changes ? { changes } : {}) } }
  }

  if (state.profile.equipment === 'unknown')
    failures.push({ rule: 'equipment', detail: 'equipment_unknown', suggestion: "Set equipment to 'full_gym', 'bodyweight', or a list such as ['dumbbell', 'bench']." })
  const days = expandDays(state.brief, failures)
  if (failures.length) return finish()

  const base = pool ?? defaultSolverPool()
  const preferred = new Set(state.profile.preferred)
  const available = filteredPool(state, base)
  if (!available.length) {
    failures.push({ rule: 'equipment', detail: 'empty_pool', suggestion: 'Add equipment or remove exclusions and limitations.' })
    return finish()
  }

  const prior = priorWorkouts(state.draft)
  const usedElsewhere = new Set<string>()
  const secondaryMuscleCounts = new Map<string, number>()
  const workouts: CoachWorkout[] = []
  const reports: DayReport[] = []

  days.forEach((day, index) => {
    const constraints = scopedConstraints(state.brief, index)
    const includes: SolverExercise[] = []
    for (const c of constraints) {
      if (c.kind !== 'include') continue
      const found = (c.catalogId ? base.find(exercise => exercise.id === c.catalogId) : undefined) ?? findExercise(c.query, base)
      if (!found) failures.push({ day: day.ref, rule: 'include', detail: `not_found:${c.query}`, suggestion: 'Use an exercise name from the catalog.' })
      else if (!available.includes(found)) failures.push({ day: day.ref, rule: 'include', detail: `unavailable:${found.id}`, suggestion: 'Allow the equipment it needs or remove the conflicting exclusion.' })
      else if (!includes.includes(found)) includes.push(found)
    }
    const context: DayContext = {
      day, index, nextFocus: days[index + 1]?.focus, constraints, pool: available, includes,
      prior: prior[index]?.exercises.map(exercise => exercise.catalogId) ?? [],
      usedElsewhere,
      secondaryMuscleCounts,
      experience: state.profile.experience, preferred,
    }
    const rangeRelaxations: Relaxation[] = []
    const range = countRange(context, dayGroups(day.focus, constraints), rangeRelaxations)
    const duration = lastOf(constraints, 'duration')
    const maxSeconds = duration ? duration.maxMinutes * 60 : Infinity

    let chosen: { attempt: DayAttempt; workout: CoachWorkout; prescriptions: Prescription[] } | undefined
    for (let n = range.target; n >= range.lo && !chosen; n--) {
      const attempt = solveDay(context, n, rangeRelaxations)
      if (attempt.failures.length) { chosen ??= undefined; if (n === range.lo) chosen = { attempt, workout: undefined as never, prescriptions: [] }; continue }
      for (let level = 0; level <= 4; level++) {
        const prescriptions = prescribe(attempt.slots, constraints, level, state.profile.experience)
        const workout = renderWorkout(day, attempt.slots, prescriptions, available)
        const fits = workout.schedule!.estimatedSeconds <= maxSeconds
        if (fits || (n === range.lo && level === 4)) {
          if (!fits) attempt.relaxations.push({ rule: 'duration', reason: `${day.ref}: ${Math.ceil(workout.schedule!.estimatedSeconds / 60)} min exceeds ${duration!.maxMinutes} min at the minimum dose` })
          chosen = { attempt, workout, prescriptions }
          break
        }
      }
    }
    if (!chosen || chosen.attempt.failures.length) {
      failures.push(...(chosen?.attempt.failures ?? [{ day: day.ref, rule: 'pool', detail: 'no_feasible_day' }]))
      return
    }
    const { attempt, workout } = chosen
    relaxations.push(...attempt.relaxations)
    for (const slot of attempt.slots) {
      usedElsewhere.add(slot.exercise!.id)
      if (slot.group >= 0 && !attempt.groups[slot.group]?.primary) {
        const m = slot.exercise!.primaryMuscles[0]
        if (m) secondaryMuscleCounts.set(m, (secondaryMuscleCounts.get(m) ?? 0) + 1)
      }
    }
    workouts.push(workout)
    const groupCounts = attempt.groups.map((_, group) => attempt.slots.filter(slot => groupIndexOf(slot.exercise!, attempt.groups) === group).length)
    reports.push({
      ref: day.ref,
      title: day.title,
      focus: day.focus,
      ...(day.weekday !== undefined ? { weekday: day.weekday } : {}),
      exerciseCount: attempt.slots.length,
      primaryCount: attempt.groups[0]?.primary ? groupCounts[0] : 0,
      secondaryCounts: attempt.groups.flatMap((group, index) => (group.primary ? [] : [groupCounts[index]])),
      estimatedMinutes: Math.ceil(workout.schedule!.estimatedSeconds / 60),
      slots: attempt.slots.map((slot): DaySlotReport => {
        const group = attempt.groups[groupIndexOf(slot.exercise!, attempt.groups)]
        return {
          catalogId: slot.exercise!.id,
          ...(slot.role ? { role: slot.role } : {}),
          group: !group ? 'other' : group.primary ? 'primary' : 'secondary',
          kept: !!slot.kept,
        }
      }),
    })
  })
  if (failures.length) return finish(undefined, reports)

  const split = state.brief.split
  const draft: Draft = workouts.length === 1 && !state.brief.weekdays?.length
    ? { version: 1, kind: 'workout_draft', workout: workouts[0], assumptions: [] }
    : {
        version: 1,
        kind: 'routine_draft',
        workouts,
        routine: state.brief.weekdays?.length
          ? {
              type: 'SEQUENTIAL',
              title: split ? SPLIT_TITLES[split] : 'Weekly Routine',
              startsOnMonday: true,
              days: Array.from({ length: 7 }, (_, weekday) => {
                const index = days.findIndex(day => day.weekday === weekday)
                return index >= 0 ? { kind: 'workout' as const, workoutRef: workouts[index].ref } : { kind: 'rest' as const }
              }),
            }
          : { type: 'WEEKLY_COMPLETION', title: split ? SPLIT_TITLES[split] : 'Weekly Routine', workoutRefs: workouts.map(workout => workout.ref) },
        assumptions: [],
      }
  const parsed = coachResponseSchema.safeParse(draft)
  if (!parsed.success) {
    failures.push({ rule: 'schema', detail: parsed.error.issues.map(issue => issue.message).join('; ') })
    return finish(undefined, reports)
  }
  return finish(draft, reports, state.draft ? diffDrafts(prior, workouts) : undefined)
}

// ---------------------------------------------------------------------------
// Save-time validation

/** Re-check a (possibly user-edited) draft against the explicit constraints in the state. */
export function validateDraftAgainstState(state: CoachState, draft: Draft, pool?: SolverExercise[]): string[] {
  const errors: string[] = []
  const parsed = coachResponseSchema.safeParse(draft)
  if (!parsed.success) errors.push(...parsed.error.issues.map(issue => `schema: ${issue.message}`))
  const days = expandDays(state.brief, [])
  const workouts = draftWorkouts(draft)
  if (days.length && workouts.length !== days.length) errors.push(`expected ${days.length} workouts, found ${workouts.length}`)
  const byId = lookupMap(pool)
  const allowed = equipmentFilter(state.profile.equipment)

  workouts.forEach((workout, index) => {
    const day = days[index]
    const at = workout.ref
    const constraints = scopedConstraints(state.brief, index)
    const exercises = workout.exercises.map(item => byId.get(item.catalogId))
    workout.exercises.forEach((item, position) => {
      const exercise = exercises[position]
      if (!exercise) return void errors.push(`${at}[${position + 1}]: unknown exercise ${item.catalogId}`)
      if (!allowed(exercise)) errors.push(`${at}[${position + 1}]: ${exercise.id} needs unavailable equipment`)
      for (const c of constraints) if (c.kind === 'exclude' && excludedBy(c, exercise)) errors.push(`${at}[${position + 1}]: ${exercise.id} is excluded`)
    })
    if (new Set(workout.exercises.map(item => item.catalogId)).size !== workout.exercises.length) errors.push(`${at}: duplicate exercise`)
    const known = exercises.filter((exercise): exercise is SolverExercise => !!exercise)
    const n = workout.exercises.length

    const count = lastOf(constraints, 'exercise_count')
    if (count && ((count.min !== undefined && n < count.min) || (count.max !== undefined && n > count.max)))
      errors.push(`${at}: ${n} exercises outside ${count.min ?? 0}-${count.max ?? '∞'}`)

    if (day) {
      const groups = dayGroups(day.focus, constraints)
      groups.forEach((group, groupIndex) => {
        if (!group.explicit) return
        const value = known.filter(exercise => groupIndexOf(exercise, groups) === groupIndex).length
        if (value < group.min || value > group.max) errors.push(`${at}: ${value} ${group.key} exercises outside ${group.min}-${group.max === Infinity ? '∞' : group.max}`)
      })
      const roles = constraints.filter((c): c is Extract<Constraint, { kind: 'slot_role' }> => c.kind === 'slot_role')
      for (const role of roles) {
        const position = resolvePosition(role.position, n)
        const exercise = exercises[position]
        if (exercise && !satisfiesRole(exercise, role.role, groups, role.target))
          errors.push(`${at}[${position + 1}]: expected ${role.role}${role.target ? ` (${role.target})` : ''}`)
      }
    }

    const dayScheme = lastOf(constraints, 'scheme', c => c.slotIndex === undefined)
    workout.exercises.forEach((item, position) => {
      const scheme = lastOf(constraints, 'scheme', c => c.slotIndex === position) ?? dayScheme
      if (!scheme) return
      if (scheme.sets && (item.sets.length < scheme.sets.min || item.sets.length > scheme.sets.max))
        errors.push(`${at}[${position + 1}]: ${item.sets.length} sets outside ${scheme.sets.min}-${scheme.sets.max}`)
      if (scheme.reps && item.sets.some(set => set.kind !== 'strength' || set.repetitions < scheme.reps!.min || set.repetitions > scheme.reps!.max))
        errors.push(`${at}[${position + 1}]: repetitions outside ${scheme.reps.min}-${scheme.reps.max}`)
      if (scheme.restSeconds !== undefined && (item.guidance?.restSeconds ?? 60) !== scheme.restSeconds)
        errors.push(`${at}[${position + 1}]: rest must be ${scheme.restSeconds}s`)
    })

    const duration = lastOf(constraints, 'duration')
    const seconds = estimateWorkoutSeconds(workout, pool)
    if (duration && seconds > duration.maxMinutes * 60) errors.push(`${at}: ${Math.ceil(seconds / 60)} min exceeds ${duration.maxMinutes} min`)

    for (const c of constraints) {
      if (c.kind !== 'include') continue
      const target = c.catalogId ?? findExercise(c.query, [...byId.values()])?.id
      if (c.position && workout.exercises[resolvePosition(c.position, n)]?.catalogId !== target)
        errors.push(`${at}: expected ${c.query} at ${c.position}`)
      const present = workout.exercises.some(item => item.catalogId === target || (byId.get(item.catalogId) && findExercise(c.query, [byId.get(item.catalogId)!])))
      if (!present) errors.push(`${at}: missing included exercise ${c.query}`)
    }
  })
  return errors
}
