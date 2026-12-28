import type { WorkoutRecord, WorkoutRecordExercise } from '../../apps/client/types/api'
import { displayLoad, type LoadUnit } from '../../apps/client/utils/load'
import { formatSeconds } from '../../apps/client/utils/workoutUtils'
import { previousByExercise, previousWorkingIndex } from '../../apps/client/features/workout-session/previous'

type Observation = { name: string; text: string }
type Comparison = { kind: 'gain' | 'focus' | 'change' | 'steady'; text: string }

const positive = (value: number) => Number.isSafeInteger(value) && value > 0
const total = (values: number[]) => values.reduce((sum, value) => sum + value, 0)
const count = (n: number, label: string) => `${n} ${label}${n === 1 ? '' : 's'}`

function performance(exercise: WorkoutRecordExercise) {
  const { durationSeconds, reps, weight } = exercise
  if (exercise.stagedSets?.length || exercise.amrapSetIndices?.length) return
  if (durationSeconds != null && !Array.isArray(durationSeconds)) return
  if (durationSeconds?.length) {
    if (reps?.length || weight?.length || !durationSeconds.every(positive)) return
    return { kind: 'timed' as const, sets: durationSeconds.length, seconds: total(durationSeconds) }
  }
  // Old records without set types cannot reliably distinguish warm-ups from working sets.
  const first = previousWorkingIndex(exercise, 1)
  if (first < 0) return
  const kg = weight[first]
  if (!Number.isFinite(kg) || kg <= 0) return
  const warmups = new Set(exercise.warmupSetIndices)
  const work = reps.filter((_, i) => !warmups.has(i))
  if (!work.every(positive) || weight.some((load, i) => !warmups.has(i) && load !== kg)) return
  return { kind: 'strength' as const, sets: work.length, reps: work, kg }
}

type Performance = NonNullable<ReturnType<typeof performance>>

function compare(now: Performance, prior: Performance, unit: LoadUnit): Comparison | undefined {
  if (now.sets !== prior.sets) return
  if (now.kind === 'timed' && prior.kind === 'timed') {
    const duration = formatSeconds(now.seconds)
    const intervals = count(now.sets, 'interval')
    return now.seconds === prior.seconds
      ? { kind: 'steady', text: `You matched your previous ${duration} across ${intervals}.` }
      : {
          kind: 'change',
          text: `You logged ${duration} across ${intervals}, compared with ${formatSeconds(prior.seconds)} last time.`,
        }
  }
  if (now.kind !== 'strength' || prior.kind !== 'strength') return

  const sets = count(now.sets, 'working set')
  const load = `${displayLoad(now.kg, unit)} ${unit}`
  const reps = total(now.reps)
  const before = total(prior.reps)
  if (now.kg === prior.kg) {
    const result = `${count(reps, 'rep')} across ${sets} at ${load}`
    if (reps === before)
      return { kind: 'steady', text: `You matched your previous total of ${result}.` }
    if (reps > before)
      return { kind: 'gain', text: `You completed ${result}, up from ${before} last time.` }
    return {
      kind: 'focus',
      text: `You completed ${result}, down from ${before} last time. Check whether your rest or effort changed.`,
    }
  }
  const oldLoad = displayLoad(prior.kg, unit)
  if (oldLoad === displayLoad(now.kg, unit) || !now.reps.every((n, i) => n === prior.reps[i]))
    return
  return {
    kind: now.kg > prior.kg ? 'gain' : 'change',
    text: `You repeated ${count(reps, 'rep')} across ${sets} at ${load}, compared with ${oldLoad} ${unit} last time.`,
  }
}

export function postWorkoutAnalysis(
  record: WorkoutRecord,
  history: WorkoutRecord[],
  unit: LoadUnit
): Observation[] {
  const start = record.startTime ?? record.createdAt
  const cutoff = Date.parse(start)
  const previous = previousByExercise(
    history.filter(
      (candidate) =>
        record.workoutId &&
        candidate.workoutId === record.workoutId &&
        candidate.id !== record.id &&
        Date.parse(candidate.createdAt) < cutoff
    ),
    start
  )
  const highlights = new Map<Comparison['kind'], Observation>()
  let baseline: Observation | undefined
  for (const exercise of record.exerciseRecords) {
    const { exerciseId, exerciseName: name, occurrence } = exercise
    if (
      !exerciseId ||
      !name?.trim() ||
      occurrence !== 0 ||
      record.exerciseRecords.filter((item) => item.exerciseId === exerciseId).length !== 1
    )
      continue
    const now = performance(exercise)
    if (!now) continue
    const matches = previous.get(exerciseId)
    const last = matches?.size === 1 ? matches.get(0) : undefined
    const prior = last && performance(last)
    const comparison = prior && compare(now, prior, unit)
    if (comparison && !highlights.has(comparison.kind)) {
      highlights.set(comparison.kind, { name, text: comparison.text })
    }
    if (!baseline) {
      const result =
        now.kind === 'timed'
          ? `${formatSeconds(now.seconds)} across ${count(now.sets, 'interval')}`
          : `${count(total(now.reps), 'rep')} across ${count(now.sets, 'working set')} at ${displayLoad(now.kg, unit)} ${unit}`
      baseline = {
        name,
        text: `You logged ${result}. Use this as a baseline for your next session.`,
      }
    }
  }
  const results = [
    highlights.get('gain'),
    highlights.get('focus'),
    highlights.get('change'),
    highlights.get('steady'),
  ].filter((entry): entry is Observation => !!entry)
  return results.length ? results.slice(0, 2) : baseline ? [baseline] : []
}
