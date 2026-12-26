import type { Exercise, WorkoutSet, WorkoutExercise } from '../types/workout'
import type {
  WorkoutExercise as CreateWorkoutExercise,
  TemplateExercise,
  CreateWorkoutRequest,
} from '../types/workout'
import type { ApiWorkout, ApiWorkoutExercise, UpdateWorkoutRequest } from '../types/api'
import type { WorkoutRecord, WorkoutRecordExercise } from '../types/api'
import { normalizeSupersetGroups } from '../features/workouts/supersets'

export function summarizeWorkoutExercises(exercises: ApiWorkoutExercise[], restSeconds: number) {
  let strengthSets = 0
  let intervals = 0
  let cardioSeconds = 0
  for (const exercise of exercises) {
    if (exercise.category === 'CARDIO' || exercise.coachPrescription?.sets[0]?.kind === 'timed') {
      intervals += exercise.durationSeconds?.length ?? 0
      cardioSeconds += exercise.durationSeconds?.reduce((sum, seconds) => sum + seconds, 0) ?? 0
    } else strengthSets += exercise.reps?.length ?? 0
  }
  return {
    strengthSets,
    intervals,
    estimatedMinutes: Math.ceil((strengthSets * (90 + restSeconds) + cardioSeconds) / 60),
  }
}

export const calculateSetVolume = (set: WorkoutSet): number => {
  const reps = set.reps ?? 0
  const weight = set.weight ?? 0
  return reps * weight
}

export const calculateExerciseVolume = (sets: WorkoutSet[]): number => {
  return sets.reduce((total, set) => total + calculateSetVolume(set), 0)
}

export const calculateWorkoutVolume = (exercises: WorkoutExercise[]): number => {
  return exercises.reduce((total, exercise) => total + calculateExerciseVolume(exercise.sets), 0)
}

export const formatVolume = (volume: number, unit: 'lbs' | 'kg' = 'kg'): string => {
  if (volume >= 1000) {
    return `${(volume / 1000).toFixed(1)}k ${unit}`
  }
  return `${volume.toLocaleString()} ${unit}`
}

/** Determine if an exercise record is cardio/time-based (no reps but has durationSeconds). */
export const isCardioExerciseRecord = (ex: WorkoutRecordExercise): boolean => {
  return (!ex.reps || ex.reps.length === 0) && !!ex.durationSeconds && ex.durationSeconds.length > 0
}

/** Total sets counting strength sets OR cardio intervals. */
export const countSetsForRecord = (record: WorkoutRecord): number => {
  return record.exerciseRecords.reduce((total, ex) => {
    const strengthSets = ex.reps?.length || 0
    if (strengthSets > 0) return total + strengthSets
    if (isCardioExerciseRecord(ex)) return total + (ex.durationSeconds?.length || 0)
    return total
  }, 0)
}

/** Compute total volume (only strength exercises). */
export const computeVolumeForRecord = (record: WorkoutRecord): number => {
  return record.exerciseRecords.reduce((total, ex) => {
    if (!ex.reps || !ex.weight || ex.reps.length === 0) return total
    return total + ex.reps.reduce((acc, reps, i) => acc + reps * (ex.weight[i] || 0), 0)
  }, 0)
}

/** Sum of all cardio/time durations across exercises (in seconds). */
export const computeCardioDurationForRecord = (record: WorkoutRecord): number => {
  return record.exerciseRecords.reduce((sum, ex) => {
    if (!isCardioExerciseRecord(ex)) return sum
    return sum + (ex.durationSeconds?.reduce((a, b) => a + (b || 0), 0) || 0)
  }, 0)
}

/** Format seconds to H:MM:SS or M:SS. */
export const formatSeconds = (secs?: number): string => {
  const s = Math.max(0, Math.floor(secs || 0))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const ss = s % 60
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(ss).padStart(2, '0')}`
  return `${m}:${String(ss).padStart(2, '0')}`
}

function isDropTarget(effort: {
  weight: number | null
  reps: number | null
}): effort is { weight: number; reps: number } {
  return (
    effort.weight != null &&
    Number.isFinite(effort.weight) &&
    effort.weight >= 0 &&
    effort.reps != null &&
    Number.isSafeInteger(effort.reps) &&
    effort.reps > 0
  )
}

/**
 * Converts internal WorkoutExercise format to server TemplateExercise format
 */
export const convertToTemplateExercise = (exercise: CreateWorkoutExercise): TemplateExercise => {
  if (exercise.category === 'CARDIO' || exercise.coachPrescription?.sets[0]?.kind === 'timed') {
    // For cardio, send durationSeconds (per-interval values). If multiple, server may accept array via TemplateExercise type.
    // Our Api type defines durationSeconds?: number[] for TemplateExercise; build from per-set durationSeconds.
    const durations = exercise.sets
      .map((s) => (typeof s.durationSeconds === 'number' ? s.durationSeconds : null))
      .filter((v): v is number => v != null)
    return {
      exerciseId: exercise.id,
      durationSeconds: durations,
      ...exercise.additionalTemplateSets,
      notes: exercise.notes,
    } as unknown as TemplateExercise
  }
  const warmupSetIndices = exercise.sets.flatMap((set, index) =>
    set.setType === 'warmup' ? [index] : []
  )
  const dropSets = exercise.sets.flatMap((set, setIndex) => {
    const efforts = set.dropEfforts
    return efforts?.length && efforts.every(isDropTarget) ? [{ setIndex, efforts }] : []
  })
  const amrapSetIndices = exercise.sets.flatMap((set, index) => (set.amrap ? [index] : []))
  return {
    exerciseId: exercise.id,
    reps: exercise.sets
      .map((set) => (set.amrap ? 0 : set.reps))
      .filter((v): v is number => v != null),
    weight: exercise.sets.map((set) => set.weight).filter((v): v is number => v != null),
    ...(warmupSetIndices.length ? { warmupSetIndices } : {}),
    ...exercise.additionalTemplateSets,
    ...(amrapSetIndices.length ? { amrapSetIndices } : {}),
    ...(dropSets.length ? { dropSets } : {}),
    notes: exercise.notes,
  }
}

/**
 * Converts internal workout data to server CreateWorkoutRequest format
 */
export const convertToCreateWorkoutRequest = (
  name: string,
  exercises: CreateWorkoutExercise[],
  notes?: string
): CreateWorkoutRequest => {
  return {
    title: name,
    notes: notes?.trim() || undefined,
    template: {
      exercises: exercises.map(convertToTemplateExercise),
    },
  }
}

/**
 * Build an UpdateWorkoutRequest honoring partial updates. If template is provided,
 * the backend requires it to be complete; here we only include template when explicitly asked.
 */
export const buildUpdateWorkoutRequest = (params: {
  title?: string
  notes?: string
  exercises?: CreateWorkoutExercise[]
}): UpdateWorkoutRequest => {
  const payload: UpdateWorkoutRequest = {}
  if (params.title && params.title.trim()) payload.title = params.title
  if (typeof params.notes !== 'undefined') {
    const trimmed = params.notes?.trim()
    if (trimmed && trimmed.length > 0) payload.notes = trimmed
    else payload.notes = null
  }
  if (params.exercises) {
    payload.template = {
      exercises: params.exercises.map(convertToTemplateExercise),
    }
  }
  return payload
}

/** Convert an ApiWorkout to editable WorkoutExercise[] used by the editor */
export const apiWorkoutToEditableExercises = (workout: ApiWorkout): CreateWorkoutExercise[] => {
  return normalizeSupersetGroups(
    workout.workoutTemplate.exercises.map((ex) => {
      const isTimed = ex.category === 'CARDIO' || ex.coachPrescription?.sets[0]?.kind === 'timed'

      return {
        // Editor expects Exercise-like object with id/name/muscles.
        // Use API exerciseTitle when present; fall back to a readable ID.
        id: ex.exerciseId,
        name: ex.exerciseTitle?.trim() || ex.exerciseId.replace(/_/g, ' '),
        notes: ex.notes ?? undefined,
        ...(ex.supersetGroup ? { supersetGroup: ex.supersetGroup } : {}),
        additionalTemplateSets: isTimed
          ? (ex.reps?.length ?? 0) > 0
            ? { reps: ex.reps, weight: ex.weight }
            : undefined
          : ex.durationSeconds?.length
            ? { durationSeconds: ex.durationSeconds }
            : undefined,
        level: 'INTERMEDIATE',
        force: 'PUSH',
        mechanic: 'COMPOUND',
        equipment: 'OTHER',
        primaryMuscles: ex.primaryMuscles || [],
        secondaryMuscles: ex.secondaryMuscles || [],
        instructions: [],
        category: ex.category,
        coachPrescription: ex.coachPrescription,
        sets: isTimed
          ? (typeof ex.durationSeconds === 'number'
              ? [ex.durationSeconds]
              : (ex.durationSeconds ?? [0])
            ).map((durationSeconds) => ({
              reps: null,
              weight: null,
              durationSeconds,
            }))
          : (ex.reps ?? []).map((reps, i) => {
              const dropSet = ex.dropSets?.find((set) => set.setIndex === i)
              return {
                reps: ex.amrapSetIndices?.includes(i) ? null : reps,
                ...(ex.amrapSetIndices?.includes(i) ? { amrap: true } : {}),
                ...(dropSet && { dropEfforts: dropSet.efforts }),
                weight: ex.weight?.[i] ?? null,
                ...(ex.warmupSetIndices?.includes(i) ? { setType: 'warmup' as const } : {}),
                ...(ex.coachPrescription?.sets[i]?.kind === 'strength' &&
                ex.coachPrescription.sets[i].load.kind === 'bodyweight'
                  ? { coachBodyweight: true }
                  : {}),
              }
            }),
      }
    })
  )
}

/**
 * Validates workout data before sending to server
 */
export const validateWorkoutData = (
  name: string,
  exercises: CreateWorkoutExercise[],
  notes = ''
): string | null => {
  if (!name.trim()) {
    return 'Workout name is required'
  }

  if (name.length > 100) return 'Keep the workout name within 100 characters.'
  if (notes.length > 1000) return 'Keep notes within 1,000 characters.'

  if (exercises.length === 0) {
    return 'At least one exercise is required'
  }

  for (const exercise of exercises) {
    if (exercise.sets.length === 0) {
      return `Exercise "${exercise.name}" must have at least one set`
    }
    if (exercise.category === 'CARDIO' || exercise.coachPrescription?.sets[0]?.kind === 'timed') {
      for (const set of exercise.sets) {
        if (!Number.isInteger(set.durationSeconds) || (set.durationSeconds ?? 0) <= 0) {
          return `All cardio intervals must have a positive duration in "${exercise.name}"`
        }
      }
      continue
    }
    for (const set of exercise.sets) {
      if (set.dropEfforts && !set.dropEfforts.every(isDropTarget)) {
        return `All drops must have a valid weight and positive whole reps in "${exercise.name}"`
      }
      if ((!set.amrap && set.reps == null) || set.weight == null) {
        return `All sets must have reps and weight in "${exercise.name}"`
      }
      if (!set.amrap && (!Number.isInteger(set.reps) || (set.reps ?? 0) <= 0)) {
        return `All sets must have whole, positive reps in "${exercise.name}"`
      }
      if (!Number.isFinite(set.weight) || (set.weight ?? 0) < 0) {
        return `Enter a finite weight of 0 or more in "${exercise.name}"`
      }
    }
  }

  return null
}

/** Picker changes remain local until Done; reselecting restores the original targets. */
export const toggleExerciseSelection = (
  pending: WorkoutExercise[],
  exercise: Exercise,
  original: WorkoutExercise[]
): WorkoutExercise[] => {
  if (pending.some((item) => item.id === exercise.id)) {
    return pending.filter((item) => item.id !== exercise.id)
  }
  const existing = original.find((item) => item.id === exercise.id)
  return [
    ...pending,
    existing ?? {
      ...exercise,
      sets: [
        exercise.category === 'CARDIO'
          ? { reps: null, weight: null, durationSeconds: 0 }
          : { reps: null, weight: null },
      ],
    },
  ]
}

export const parseWorkoutDuration = (text: string): number | null => {
  const match = /^(\d+):([0-5]\d)$/.exec(text.trim())
  if (!match) return null
  const seconds = Number(match[1]) * 60 + Number(match[2])
  return Number.isSafeInteger(seconds) ? seconds : null
}
