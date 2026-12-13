import { exerciseCatalog } from '../../lib/data/exercises'
import type { ApiExercise } from '../../types/api'

export const muscleGroups = [
  { label: 'All muscles', muscles: [] },
  { label: 'Chest', muscles: ['chest'] },
  { label: 'Back', muscles: ['lats', 'middle back', 'lower back', 'traps'] },
  { label: 'Shoulders', muscles: ['shoulders', 'neck'] },
  { label: 'Arms', muscles: ['biceps', 'triceps', 'forearms'] },
  { label: 'Legs', muscles: ['quadriceps', 'hamstrings', 'calves', 'adductors', 'abductors'] },
  { label: 'Glutes', muscles: ['glutes'] },
  { label: 'Core', muscles: ['abdominals'] },
]

export function exerciseLabel(value: string | null) {
  if (value === null) return 'Unknown'
  if (value === 'BODY_ONLY') return 'Bodyweight'
  if (value === 'EZ_CURL_BAR' || value === 'E_Z_CURL_BAR') return 'EZ curl bar'
  const words = value.toLowerCase().replace(/_/g, ' ')
  return words.charAt(0).toUpperCase() + words.slice(1)
}

export const collection = [...exerciseCatalog].sort((a, b) => a.name.localeCompare(b.name))
export const equipmentOptions = [
  ...new Set(collection.flatMap((item) => (item.equipment ? [item.equipment] : []))),
].sort((a, b) => exerciseLabel(a).localeCompare(exerciseLabel(b)))

function normalize(text: string) {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}

function indexExercise(exercise: ApiExercise) {
  const name = normalize(exercise.name)
  const metadata = normalize(
    [
      ...exercise.primaryMuscles,
      ...exercise.secondaryMuscles,
      exercise.equipment ? exerciseLabel(exercise.equipment) : '',
      exerciseLabel(exercise.category),
    ].join(' ')
  )
  return { exercise, name, text: name + ' ' + metadata }
}

const indexed = collection.map(indexExercise)

export function filterCollection({
  search,
  muscles,
  equipment,
  recent = [],
  additional = [],
}: {
  search: string
  muscles: readonly string[]
  equipment: string | null
  recent?: readonly string[]
  additional?: readonly ApiExercise[]
}): ApiExercise[] {
  const query = normalize(search)
    .replace(/\brdl\b/g, 'romanian deadlift')
    .replace(/\bdb\b/g, 'dumbbell')
  if (!query && !equipment && !muscles.length && !additional.length) return collection
  const terms = query.split(' ')
  const positions = new Map(recent.map((id, i) => [id, i]))
  const entries = additional.length ? indexed.concat(additional.map(indexExercise)) : indexed
  const matches = []
  for (const { exercise, name, text } of entries) {
    if (equipment && exercise.equipment !== equipment) continue
    if (muscles.length && !exercise.primaryMuscles.some((muscle) => muscles.includes(muscle)))
      continue
    const includes = (field: string) =>
      terms.every((term) =>
        term === 'ohp'
          ? /military press|overhead (shoulder )?press/.test(field)
          : field.includes(term)
      )
    const rank =
      name === query ? 0 : name.startsWith(query) ? 1 : includes(name) ? 2 : includes(text) ? 3 : -1
    if (rank >= 0)
      matches.push({
        exercise,
        rank,
        position: query ? (positions.get(exercise.id) ?? recent.length) : 0,
      })
  }
  return matches
    .sort(
      (a, b) =>
        a.rank - b.rank || a.position - b.position || a.exercise.name.localeCompare(b.exercise.name)
    )
    .map((m) => m.exercise)
}
