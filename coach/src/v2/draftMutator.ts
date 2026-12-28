import { coachResponseSchema, type CoachWorkout } from '../contracts'
import type { Draft, DraftOp } from './types'
import {
  defaultSolverPool,
  draftWorkouts,
  estimateWorkoutSeconds,
  findExercise,
  type SolverExercise,
} from './workoutSolver'

export type MutateDraftResult = {
  ok: boolean
  draft?: Draft
  summary?: string
  error?: string
}

type WorkoutExercise = CoachWorkout['exercises'][number]

function defaultLoad(exercise: SolverExercise) {
  return exercise.equipment === 'BODY_ONLY'
    ? ({ kind: 'bodyweight' } as const)
    : ({ kind: 'user_selected' } as const)
}

function adaptLoad(
  load: Extract<WorkoutExercise['sets'][number], { kind: 'strength' }>['load'],
  exercise: SolverExercise
) {
  if (load.kind === 'kilograms') return load
  return defaultLoad(exercise)
}

function applyScheme(
  entry: WorkoutExercise,
  op: Pick<DraftOp, 'sets' | 'reps' | 'restSeconds'>
): WorkoutExercise {
  let sets = entry.sets.map((set) => ({ ...set }))
  if (op.sets !== undefined) {
    const template = sets[0] ?? {
      kind: 'strength' as const,
      repetitions: op.reps ?? 10,
      load: { kind: 'user_selected' as const },
    }
    sets =
      op.sets <= sets.length
        ? sets.slice(0, op.sets)
        : [
            ...sets,
            ...Array.from({ length: op.sets - sets.length }, () => ({ ...template })),
          ]
  }
  if (op.reps !== undefined) {
    const reps = op.reps
    sets = sets.map((set) =>
      set.kind === 'strength' ? { ...set, repetitions: reps } : set
    )
  }

  let guidance = entry.guidance ? { ...entry.guidance } : undefined
  if (op.reps !== undefined) {
    guidance = { ...guidance, repetitionsRange: { min: op.reps, max: op.reps } }
  }
  if (op.restSeconds !== undefined) {
    guidance = { ...guidance, restSeconds: op.restSeconds }
  }

  return {
    ...entry,
    sets,
    ...(guidance ? { guidance } : {}),
  }
}

function buildAddedExercise(
  exercise: SolverExercise,
  op: Pick<DraftOp, 'sets' | 'reps' | 'restSeconds'>
): WorkoutExercise {
  const compound = exercise.mechanic === 'COMPOUND'
  const setCount = op.sets ?? 3
  const repsMin = op.reps ?? (compound ? 8 : 10)
  const repsMax = op.reps ?? (compound ? 10 : 12)
  const restSeconds = op.restSeconds ?? (compound ? 120 : 60)
  const load = defaultLoad(exercise)

  return {
    catalogId: exercise.id,
    sets: Array.from({ length: setCount }, () => ({
      kind: 'strength' as const,
      repetitions: repsMax,
      load,
    })),
    guidance: {
      restSeconds,
      repetitionsRange: { min: repsMin, max: repsMax },
    },
  }
}

function validateSlot(slot: number | undefined, max: number, label = 'slot'): string | undefined {
  if (slot === undefined) return `${label} is required.`
  if (!Number.isInteger(slot) || slot < 1 || slot > max) {
    return `${label} ${slot} is out of range (1-${max}).`
  }
  return undefined
}

function withRecalculatedSchedule(
  workout: CoachWorkout,
  exercises: WorkoutExercise[],
  pool: readonly SolverExercise[]
): CoachWorkout {
  const updated: CoachWorkout = { ...workout, exercises }
  return {
    ...updated,
    schedule: {
      estimatedSeconds: Math.round(estimateWorkoutSeconds(updated, pool)),
      transitionSeconds: Math.max(0, exercises.length - 1) * 30,
    },
  }
}

/** Purely apply a structured draft edit operation and validate against `coachResponseSchema`. */
export function mutateDraft(
  draft: Draft,
  op: DraftOp,
  pool?: readonly SolverExercise[]
): MutateDraftResult {
  const catalogPool = pool ?? defaultSolverPool()
  const ordered = draftWorkouts(draft)
  const day = op.day ?? 1

  if (!Number.isInteger(day) || day < 1 || day > ordered.length) {
    return {
      ok: false,
      error: `Day ${day} is out of range (1-${ordered.length}).`,
    }
  }

  const targetWorkout = ordered[day - 1]
  const exercises = targetWorkout.exercises
  let nextExercises: WorkoutExercise[]
  let summary: string

  switch (op.op) {
    case 'swap': {
      const slotError = validateSlot(op.slot, exercises.length)
      if (slotError) return { ok: false, error: slotError }
      const query = op.exerciseQuery?.trim()
      if (!query) return { ok: false, error: 'exerciseQuery is required for swap.' }

      const replacement = findExercise(query, catalogPool)
      if (!replacement) return { ok: false, error: `Exercise not found: ${query}` }

      const slotIndex = op.slot! - 1
      if (exercises.some((item, i) => i !== slotIndex && item.catalogId === replacement.id)) {
        return { ok: false, error: `${replacement.name} is already in ${targetWorkout.title}.` }
      }

      const prev = exercises[slotIndex]
      const swappedBase: WorkoutExercise = {
        ...prev,
        catalogId: replacement.id,
        sets: prev.sets.map((set) =>
          set.kind === 'strength'
            ? { ...set, load: adaptLoad(set.load, replacement) }
            : { ...set }
        ),
        ...(prev.guidance ? { guidance: { ...prev.guidance } } : {}),
      }
      const swapped =
        op.sets !== undefined || op.reps !== undefined || op.restSeconds !== undefined
          ? applyScheme(swappedBase, op)
          : swappedBase

      nextExercises = exercises.map((item, i) => (i === slotIndex ? swapped : item))
      summary = `Swapped slot ${op.slot} in ${targetWorkout.title} to ${replacement.name}.`
      break
    }

    case 'add': {
      const query = op.exerciseQuery?.trim()
      if (!query) return { ok: false, error: 'exerciseQuery is required for add.' }

      const addition = findExercise(query, catalogPool)
      if (!addition) return { ok: false, error: `Exercise not found: ${query}` }

      if (exercises.some((item) => item.catalogId === addition.id)) {
        return { ok: false, error: `${addition.name} is already in ${targetWorkout.title}.` }
      }

      const insertSlot = op.slot ?? exercises.length + 1
      const slotError = validateSlot(insertSlot, exercises.length + 1)
      if (slotError) return { ok: false, error: slotError }

      const entry = buildAddedExercise(addition, op)
      const insertIndex = insertSlot - 1
      nextExercises = [
        ...exercises.slice(0, insertIndex),
        entry,
        ...exercises.slice(insertIndex),
      ]
      summary = `Added ${addition.name} to ${targetWorkout.title} at slot ${insertSlot}.`
      break
    }

    case 'remove': {
      if (exercises.length <= 1) {
        return { ok: false, error: 'Cannot remove the last exercise from a workout.' }
      }

      let slotIndex: number
      if (op.slot !== undefined) {
        const slotError = validateSlot(op.slot, exercises.length)
        if (slotError) return { ok: false, error: slotError }
        slotIndex = op.slot - 1
      } else if (op.exerciseQuery?.trim()) {
        const found = findExercise(op.exerciseQuery.trim(), catalogPool)
        slotIndex = found ? exercises.findIndex((item) => item.catalogId === found.id) : -1
        if (slotIndex < 0) {
          return { ok: false, error: `Exercise not in ${targetWorkout.title}: ${op.exerciseQuery}` }
        }
      } else {
        return { ok: false, error: 'slot or exerciseQuery is required for remove.' }
      }

      nextExercises = exercises.filter((_, i) => i !== slotIndex)
      summary = `Removed slot ${slotIndex + 1} from ${targetWorkout.title}.`
      break
    }

    case 'move': {
      const fromError = validateSlot(op.slot, exercises.length, 'slot')
      if (fromError) return { ok: false, error: fromError }
      const toError = validateSlot(op.targetSlot, exercises.length, 'targetSlot')
      if (toError) return { ok: false, error: toError }

      const fromIndex = op.slot! - 1
      const toIndex = op.targetSlot! - 1
      nextExercises = [...exercises]
      const [moved] = nextExercises.splice(fromIndex, 1)
      nextExercises.splice(toIndex, 0, moved)
      summary = `Moved slot ${op.slot} to slot ${op.targetSlot} in ${targetWorkout.title}.`
      break
    }

    case 'set_scheme': {
      if (op.sets === undefined && op.reps === undefined && op.restSeconds === undefined) {
        return { ok: false, error: 'set_scheme requires at least one of sets, reps, or restSeconds.' }
      }
      if (op.sets !== undefined && (!Number.isInteger(op.sets) || op.sets < 1)) {
        return { ok: false, error: 'sets must be a positive integer.' }
      }
      if (op.reps !== undefined && (!Number.isInteger(op.reps) || op.reps < 1)) {
        return { ok: false, error: 'reps must be a positive integer.' }
      }
      if (op.restSeconds !== undefined && (!Number.isInteger(op.restSeconds) || op.restSeconds < 0)) {
        return { ok: false, error: 'restSeconds must be a non-negative integer.' }
      }

      if (op.slot !== undefined) {
        const slotError = validateSlot(op.slot, exercises.length)
        if (slotError) return { ok: false, error: slotError }
        const slotIndex = op.slot - 1
        nextExercises = exercises.map((item, i) => (i === slotIndex ? applyScheme(item, op) : item))
        summary = `Updated scheme for slot ${op.slot} in ${targetWorkout.title}.`
      } else {
        nextExercises = exercises.map((item) => applyScheme(item, op))
        summary = `Updated scheme for ${targetWorkout.title}.`
      }
      break
    }

    default: {
      const exhaustive: never = op.op
      return { ok: false, error: `Unsupported draft operation: ${String(exhaustive)}` }
    }
  }

  const nextWorkout = withRecalculatedSchedule(targetWorkout, nextExercises, catalogPool)
  const nextDraft: Draft =
    draft.kind === 'workout_draft'
      ? { ...draft, workout: nextWorkout }
      : {
          ...draft,
          workouts: draft.workouts.map((workout) =>
            workout.ref === targetWorkout.ref ? nextWorkout : workout
          ),
        }

  const parsed = coachResponseSchema.safeParse(nextDraft)
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues.map((issue) => issue.message).join('; '),
    }
  }

  return { ok: true, draft: nextDraft, summary }
}
