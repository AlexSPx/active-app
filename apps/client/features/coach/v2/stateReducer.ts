import type { Constraint, CoachState, Draft, SolverReport, UpdateBriefAction } from './types'

export function createInitialCoachState(): CoachState {
  return {
    version: 2,
    profile: { equipment: 'unknown', limitations: [] },
    brief: { constraints: [], repeatAcrossDays: true },
  }
}

type Kind = Constraint['kind']
type Of<K extends Kind> = Extract<Constraint, { kind: K }>

// Merge into the first matching constraint, or append a new one.
function upsert<K extends Kind>(
  constraints: Constraint[],
  kind: K,
  match: (constraint: Of<K>) => boolean,
  patch: Partial<Of<K>>,
  base: Of<K>
): Constraint[] {
  const index = constraints.findIndex(constraint => constraint.kind === kind && match(constraint as Of<K>))
  if (index < 0) return [...constraints, { ...base, ...patch } as Constraint]
  return constraints.map((constraint, i) => (i === index ? ({ ...constraint, ...patch } as Constraint) : constraint))
}

function defined<T extends object>(value: T): Partial<T> {
  return Object.fromEntries(Object.entries(value).filter(([, item]) => item !== undefined)) as Partial<T>
}

const fieldsByPending: Record<string, (keyof UpdateBriefAction)[]> = {
  equipment: ['equipment'],
  split: ['split'],
  daysPerWeek: ['daysPerWeek', 'split'],
  limitations: ['limitations'],
}

/** Merge a flat `update_brief` action into the state without dropping earlier constraints. */
export function applyBriefUpdate(state: CoachState, action: UpdateBriefAction): CoachState {
  let constraints = action.clearConstraints ? [] : [...state.brief.constraints]
  const targetScope = action.day !== undefined ? action.day - 1 : ('all' as const)
  const sameScope = (constraint: { scope: unknown }) => constraint.scope === targetScope

  if (action.exerciseCountMin !== undefined || action.exerciseCountMax !== undefined)
    constraints = upsert(constraints, 'exercise_count', sameScope, defined({ min: action.exerciseCountMin, max: action.exerciseCountMax }), { kind: 'exercise_count', scope: targetScope })
  if (action.primaryMuscleMin !== undefined || action.primaryMuscleMax !== undefined)
    constraints = upsert(constraints, 'muscle_count', c => sameScope(c) && c.target === 'day_primary', defined({ min: action.primaryMuscleMin, max: action.primaryMuscleMax }), { kind: 'muscle_count', scope: targetScope, target: 'day_primary' })
  if (action.secondaryMuscleMin !== undefined || action.secondaryMuscleMax !== undefined)
    constraints = upsert(constraints, 'muscle_count', c => sameScope(c) && c.target === 'day_secondary', defined({ min: action.secondaryMuscleMin, max: action.secondaryMuscleMax }), { kind: 'muscle_count', scope: targetScope, target: 'day_secondary' })
  if (action.mainCompoundPosition !== undefined)
    constraints = upsert(constraints, 'slot_role', c => sameScope(c) && c.role === 'main_compound', { position: action.mainCompoundPosition }, { kind: 'slot_role', scope: targetScope, role: 'main_compound', position: 'first' })
  if (action.secondaryCompoundPosition !== undefined)
    constraints = upsert(constraints, 'slot_role', c => sameScope(c) && c.role === 'secondary_compound', { position: action.secondaryCompoundPosition }, { kind: 'slot_role', scope: targetScope, role: 'secondary_compound', position: 'middle' })
  if (action.sets !== undefined || action.repsMin !== undefined || action.repsMax !== undefined || action.restSeconds !== undefined) {
    const existing = constraints.find((c): c is Of<'scheme'> => c.kind === 'scheme' && sameScope(c) && c.slotIndex === undefined)
    const repsMin = action.repsMin ?? existing?.reps?.min ?? action.repsMax
    const repsMax = action.repsMax ?? existing?.reps?.max ?? action.repsMin
    constraints = upsert(constraints, 'scheme', c => sameScope(c) && c.slotIndex === undefined, defined({
      sets: action.sets !== undefined ? { min: action.sets, max: action.sets } : undefined,
      reps: repsMin !== undefined && repsMax !== undefined && (action.repsMin !== undefined || action.repsMax !== undefined)
        ? { min: Math.min(repsMin, repsMax), max: Math.max(repsMin, repsMax) }
        : undefined,
      restSeconds: action.restSeconds,
    }), { kind: 'scheme', scope: targetScope })
  }
  if (action.maxMinutes !== undefined)
    constraints = upsert(constraints, 'duration', sameScope, { maxMinutes: action.maxMinutes }, { kind: 'duration', scope: targetScope, maxMinutes: action.maxMinutes })
  if (action.includeExercise) {
    const query = action.includeExercise.trim()
    if (!constraints.some(c => c.kind === 'include' && c.query.toLowerCase() === query.toLowerCase()))
      constraints.push({ kind: 'include', scope: targetScope, query })
  }
  if (action.excludeTag) {
    const tag = action.excludeTag.trim().toLowerCase()
    if (!constraints.some(c => c.kind === 'exclude' && c.tag === tag)) constraints.push({ kind: 'exclude', tag })
  }

  const limitations = action.limitations
    ? [...new Set([...state.profile.limitations, ...action.limitations.map(item => item.trim().toLowerCase()).filter(Boolean)])]
    : state.profile.limitations
  const pendingAnswered = state.pending && (fieldsByPending[state.pending.field] ?? [state.pending.field as keyof UpdateBriefAction])
    .some(field => action[field] !== undefined)

  const nextSplit = action.split ?? (action.focus && !state.brief.split ? 'single' : state.brief.split)
  const next: CoachState = {
    ...state,
    profile: {
      ...state.profile,
      ...(action.equipment !== undefined ? { equipment: action.equipment } : {}),
      limitations,
    },
    brief: {
      ...state.brief,
      ...(nextSplit !== undefined ? { split: nextSplit } : {}),
      ...(action.focus !== undefined ? { focus: action.focus } : {}),
      ...(action.daysPerWeek !== undefined ? { daysPerWeek: action.daysPerWeek } : {}),
      ...(action.repeatAcrossDays !== undefined ? { repeatAcrossDays: action.repeatAcrossDays } : {}),
      constraints,
    },
  }
  if (pendingAnswered) delete next.pending
  return next
}

export function applyAsk(state: CoachState, field: string, question: string): CoachState {
  return { ...state, pending: { field, question } }
}

/** Store a solver result; a failed solve keeps the previous draft for later partial replanning. */
export function applySolverResult(state: CoachState, result: { draft?: Draft; report: SolverReport }): CoachState {
  return { ...state, ...(result.draft ? { draft: result.draft } : {}), report: result.report }
}
