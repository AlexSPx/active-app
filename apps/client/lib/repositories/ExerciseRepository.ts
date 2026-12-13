import { launchFacade } from '../../features/launch/launchFacade'
import { exerciseCatalog as localExercises } from '../data/exercises'
import { resolveExerciseIdentities } from '../data/catalogIdentity'
import { apiService } from '../../services/apiService'
import { getDatabase } from '../db/connection'
import {
  exerciseCategorySchema,
  exerciseLogsArraySchema,
  exercisesArraySchema,
} from '../schemas/api'
import type { ApiExercise, ExerciseLogResponse } from '../../types/api'

const LOCAL_EXERCISE_ID_PREFIX = 'local:exercise:'
const CACHE_TTL_MS = 5_000
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const VALID_CATEGORIES = new Set<NonNullable<ApiExercise['category']>>(
  exerciseCategorySchema.options
)

interface CachedExerciseEntry {
  exercise: ApiExercise
  nameLower: string
}

interface WorkoutTemplateRow {
  workout_template: string | null
}

// ponytail: 5s per-db cache avoids re-querying SQLite on every search keystroke; add explicit invalidation if instant post-save search visibility is needed.
let cachedWorkoutExercises: {
  db: Awaited<ReturnType<typeof getDatabase>>
  expiresAt: number
  entries: CachedExerciseEntry[]
} | null = null

let localExerciseNamesLower: string[] | null = null

function getLocalExerciseNamesLower(): string[] {
  if (!localExerciseNamesLower) {
    localExerciseNamesLower = localExercises.map((exercise) => exercise.name.toLowerCase())
  }
  return localExerciseNamesLower
}

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value.every((item) => typeof item === 'string') ? value : []
}

function parseCategory(value: unknown): NonNullable<ApiExercise['category']> {
  return typeof value === 'string' &&
    VALID_CATEGORIES.has(value as NonNullable<ApiExercise['category']>)
    ? (value as NonNullable<ApiExercise['category']>)
    : 'STRENGTH'
}

async function loadCachedWorkoutExercises(): Promise<CachedExerciseEntry[]> {
  const db = await getDatabase()
  const now = Date.now()
  if (
    cachedWorkoutExercises &&
    cachedWorkoutExercises.db === db &&
    now < cachedWorkoutExercises.expiresAt
  ) {
    return cachedWorkoutExercises.entries
  }

  const rows = await db.getAllAsync<WorkoutTemplateRow>(`
    SELECT workout_template
    FROM workouts
    WHERE is_deleted = 0 AND workout_template IS NOT NULL
    ORDER BY COALESCE(updated_at, created_at) DESC, created_at DESC, id DESC
  `)
  const entries: CachedExerciseEntry[] = []
  const seenExerciseIds = new Set<string>()

  for (const row of rows) {
    if (!row.workout_template) continue

    let templateJson: unknown
    try {
      templateJson = JSON.parse(row.workout_template)
    } catch {
      continue
    }

    if (!templateJson || typeof templateJson !== 'object') continue
    const exercises = (templateJson as { exercises?: unknown }).exercises
    if (!Array.isArray(exercises)) continue

    for (const raw of exercises) {
      if (!raw || typeof raw !== 'object') continue
      const item = raw as Record<string, unknown>
      if (typeof item.exerciseId !== 'string' || !UUID_RE.test(item.exerciseId)) continue
      if (seenExerciseIds.has(item.exerciseId)) continue

      const name = typeof item.exerciseTitle === 'string' ? item.exerciseTitle.trim() : ''
      if (!name) continue

      seenExerciseIds.add(item.exerciseId)
      entries.push({
        nameLower: name.toLowerCase(),
        exercise: {
          id: item.exerciseId,
          name,
          level: 'BEGINNER',
          primaryMuscles: asStringArray(item.primaryMuscles),
          secondaryMuscles: asStringArray(item.secondaryMuscles),
          instructions: [],
          category: parseCategory(item.category),
        },
      })
    }
  }

  cachedWorkoutExercises = { db, expiresAt: now + CACHE_TTL_MS, entries }
  return entries
}

export class ExerciseRepository {
  get searchNetworkMode(): 'online' | 'always' {
    return launchFacade.api.backendMode() === 'remote' ? 'online' : 'always'
  }

  async search(query: string): Promise<ApiExercise[]> {
    const normalizedQuery = query.trim().toLowerCase()
    if (!normalizedQuery) return []

    if (launchFacade.api.backendMode() === 'remote') {
      const response = await apiService.searchExercises(query)
      return exercisesArraySchema.parse(response)
    }

    const cachedExercises = await loadCachedWorkoutExercises()
    const namesLower = getLocalExerciseNamesLower()
    const results: ApiExercise[] = []
    for (let i = 0; i < localExercises.length; i++) {
      if (namesLower[i].includes(normalizedQuery)) {
        results.push(localExercises[i])
      }
    }

    for (const cached of cachedExercises) {
      if (cached.nameLower.includes(normalizedQuery)) {
        results.push(cached.exercise)
      }
    }

    return results
  }

  async resolveIdentities(ids: string[]) {
    const snapshot = await apiService.getExerciseCatalog()
    return resolveExerciseIdentities(snapshot, ids)
  }

  async getLogs(exerciseId: string): Promise<ExerciseLogResponse[]> {
    if (exerciseId.startsWith(LOCAL_EXERCISE_ID_PREFIX)) return []

    const response = await apiService.getExerciseLogs(exerciseId)
    return exerciseLogsArraySchema.parse(response)
  }
}

export function clearWorkoutExerciseCache() {
  cachedWorkoutExercises = null
}
