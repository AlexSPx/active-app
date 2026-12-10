import artifact from './exercise-catalog.json'
import type { Exercise as ApiExercise } from '../schemas/api'

export type RawCatalogExercise = ApiExercise & { sourceKey: string }

export const rawExerciseCatalog = artifact as RawCatalogExercise[]

export const exerciseCatalog: ApiExercise[] = rawExerciseCatalog.map(
  ({ sourceKey: _sourceKey, ...exercise }) => exercise
)

export const exerciseCatalogById: ReadonlyMap<string, ApiExercise> = new Map(
  exerciseCatalog.map((exercise) => [exercise.id, exercise])
)
