import type { WorkoutRecord, WorkoutRecordExercise } from '../../types/api'

/** One source session per exercise, never borrowing missing rows from older sessions.
 * Legacy strength records cannot distinguish warm-ups from working sets. */
export function previousByExercise(records: WorkoutRecord[], start: string | null) {
  const cutoff = start ? Date.parse(start) : NaN
  const byExercise = new Map<string, Map<number, WorkoutRecordExercise>>()
  const prior = records
    .map((record) => ({ record, time: Date.parse(record.startTime ?? record.createdAt) }))
    .filter(({ time }) => time < cutoff)
    .sort(
      (a, b) =>
        b.time - a.time ||
        b.record.createdAt.localeCompare(a.record.createdAt) ||
        (b.record.id ?? '').localeCompare(a.record.id ?? '')
    )
  for (const { record } of prior) {
    const seen = new Set<string>()
    const ambiguous = new Set<string>()
    for (const exercise of record.exerciseRecords) {
      const id = exercise.exerciseId
      if (!id || (byExercise.has(id) && !seen.has(id)) || ambiguous.has(id)) continue
      seen.add(id)
      const occurrences = byExercise.get(id) ?? new Map<number, WorkoutRecordExercise>()
      byExercise.set(id, occurrences)
      const occurrence = exercise.occurrence
      if (
        occurrence == null ||
        !Number.isSafeInteger(occurrence) ||
        occurrence < 0 ||
        occurrences.has(occurrence)
      ) {
        ambiguous.add(id)
        occurrences.clear()
        continue
      }
      occurrences.set(occurrence, exercise)
    }
  }
  return byExercise
}

export function previousWorkingIndex(
  previous: WorkoutRecordExercise | undefined,
  number: number | null
) {
  if (
    !previous ||
    number == null ||
    !Array.isArray(previous.warmupSetIndices) ||
    !Array.isArray(previous.weight) ||
    !Array.isArray(previous.reps) ||
    previous.weight.length !== previous.reps.length
  )
    return -1
  const warmups = new Set(previous.warmupSetIndices)
  if (
    warmups.size !== previous.warmupSetIndices.length ||
    previous.warmupSetIndices.some(
      (i) => !Number.isSafeInteger(i) || i < 0 || i >= previous.reps.length
    )
  )
    return -1
  let working = 0
  for (let index = 0; index < previous.reps.length; index++) {
    if (!warmups.has(index) && ++working === number) return index
  }
  return -1
}
