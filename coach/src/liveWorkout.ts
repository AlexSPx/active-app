import { exerciseCatalogById } from '../../apps/client/lib/data/exercises'
import type { Set as SessionSet } from '../../apps/client/types/workout-session'
import { displayLoad, type LoadUnit } from '../../apps/client/utils/load'
import type { RunningWorkoutExercise as Exercise } from '../../apps/client/features/workout-session/stores/runningWorkoutStore'
import { withCoachMemory, type MemorySource } from './memory'
import { getCoachCatalog } from './v2/catalogPool'
import { createInitialCoachState } from './v2/stateReducer'
import { filteredPool } from './v2/workoutSolver'

export type LiveSuggestion = {
  title: string
  detail: string
  updated?: Exercise[]
}

export function liveWorkoutIntent(
  message: string
): import('./liveIntent').LiveRoute['intent'] | null {
  const text = message
    .trim()
    .toLowerCase()
    .replace(/[.!?]+$/, '')
    .replace(/\s+/g, ' ')
  if (/^(?:(?:my |the )?last|that|this) set (?:felt|was) (?:too |really )?easy$/.test(text))
    return 'easy'
  if (/^(?:i )?(?:missed my target|failed (?:my |the )?last set)$/.test(text)) return 'missed'
  if (/^shorten (?:this |my |the )?workout$/.test(text)) return 'shorten'
  if (/^swap (?:this )?exercise$/.test(text)) return 'swap'
  if (text === 'show technique') return 'technique'
  return null
}

function ordinary(set: SessionSet) {
  return (
    !set.amrap &&
    !set.stagedSet &&
    set.setType !== 'warmup' &&
    set.durationSeconds == null &&
    !(set.target && 'seconds' in set.target)
  )
}

// Coach-created sessions prefill planned reps and loads, while manual templates leave both empty.
function untouched(exercise: Exercise, set: SessionSet) {
  if (set.completed || set.rir != null || set.amrap || set.stagedSet || set.durationSeconds != null)
    return false
  if (set.weight == null && set.reps == null) return true
  return (
    !!exercise.coachPrescription &&
    set.target &&
    'weight' in set.target &&
    set.target.reps === set.reps &&
    set.target.weight === set.weight
  )
}

function strength(exercise: Exercise) {
  return exercise.category !== 'CARDIO' && exercise.coachPrescription?.sets[0]?.kind !== 'timed'
}

export function nextSetAdvice(
  exercises: Exercise[],
  exercise: Exercise,
  feedback: 'easy' | 'missed',
  unit: LoadUnit,
  reportedRir?: number
): LiveSuggestion {
  const sets = exercise.sessionSets
  const index = sets.findIndex((set) => !set.completed)
  const last = sets[index - 1]
  const next = sets[index]
  const easy = feedback === 'easy'
  const keep = (detail: string) => ({ title: 'Next set unchanged', detail })
  if (!last || !next || sets.slice(index + 1).some((set) => set.completed))
    return keep(
      'I need a checked set followed by an unchecked set in order. Check the set order in your workout.'
    )
  if (!strength(exercise) || !ordinary(last) || !ordinary(next))
    return keep(
      'I only adjust consecutive working sets. Warm-ups, timed sets, drop sets and AMRAP sets have different targets.'
    )
  if (
    last.weight == null ||
    !Number.isFinite(last.weight) ||
    last.weight < 0 ||
    last.reps == null ||
    !Number.isSafeInteger(last.reps) ||
    last.reps < 1
  )
    return keep(
      'Check the weight and reps you logged for your last set before adjusting the next one.'
    )
  const weight = last.weight
  const reps = last.reps + (easy ? 1 : -1)
  const target = next.target && 'weight' in next.target ? next.target : null
  const range = exercise.coachPrescription?.guidance?.repetitionsRange
  const loadLabel = (kg: number) => (kg ? `${displayLoad(kg, unit)} ${unit}` : 'bodyweight')
  if (easy && last.rir != null && last.rir < 3)
    return keep(
      `Your last set is logged with ${last.rir} reps in reserve. Check that entry before increasing the target.`
    )
  if (reps < 1 || reps > 50)
    return keep('A one-rep adjustment would fall outside the supported range of 1–50 reps.')
  if (easy && range && reps > range.max)
    return keep(
      `You reached the top of your ${range.min}–${range.max} rep range. Repeat the target after resting. If it stays easy across all working sets, review the smallest weight increase at the end of the workout.`
    )
  if (target && target.weight !== weight)
    return keep(
      `You logged ${last.reps} reps at ${loadLabel(weight)}. The next set calls for ${target.reps} at ${loadLabel(target.weight)}. Because the load changes, I can’t compare reps directly. Check that target before starting.`
    )
  if (target && (easy ? target.reps !== last.reps : target.reps <= reps))
    return keep(
      `You logged ${last.reps} reps. The next set already calls for ${target.reps} at ${loadLabel(weight)}. I’ll leave that different target in place.`
    )
  if (!untouched(exercise, next))
    return keep(
      `The next set already has an entry. I won’t overwrite it. If the weight stays the same, you can manually aim for ${reps} reps with good form.`
    )

  const sessionSets = sets.map((set, i) =>
    i === index
      ? {
          ...set,
          reps,
          weight,
          target: { reps, weight },
        }
      : set
  )
  const load = weight ? `${displayLoad(weight, unit)} ${unit} × ` : ''
  return {
    title: `Next set · ${load}${reps} ${reps === 1 ? 'rep' : 'reps'}`,
    detail: easy
      ? reportedRir != null
        ? `You completed ${last.reps} reps. Try one more at the same load after resting, then reassess how many clean reps you have left.`
        : 'Try one extra rep at the same load only if you had at least three clean reps left.'
      : 'Rest fully. Aim one rep below what you completed. Stop if your form breaks down or you feel pain.',
    updated: exercises.map((item) => (item === exercise ? { ...item, sessionSets } : item)),
  }
}

export function shortenWorkout(exercises: Exercise[]): LiveSuggestion {
  const changed: string[] = []
  const updated = exercises.map((exercise) => {
    const sets = exercise.sessionSets
    const last = sets[sets.length - 1]
    if (
      exercise.supersetGroup ||
      !strength(exercise) ||
      !last ||
      !ordinary(last) ||
      !untouched(exercise, last) ||
      !sets.slice(0, -1).some((set) => !set.completed && ordinary(set))
    )
      return exercise
    changed.push(`${exercise.name} · ${sets.length} → ${sets.length - 1} sets`)
    const sessionSets = sets.slice(0, -1)
    return { ...exercise, sessionSets, sets: sessionSets.length }
  })
  if (!changed.length)
    return {
      title: 'Keep the remaining sets',
      detail:
        'No spare unstarted strength sets to trim. You can finish early and save only checked sets.',
    }
  return {
    title: 'Remove ' + changed.length + (changed.length === 1 ? ' set' : ' sets'),
    detail:
      'Skip the final set of each exercise below. You’ll still have at least one working set for each.\n\n' +
      changed.join('\n'),
    updated,
  }
}

export function swapChoices(exercises: Exercise[], exercise: Exercise, memory?: MemorySource) {
  if (
    !strength(exercise) ||
    exercise.supersetGroup ||
    !exercise.sessionSets.length ||
    !exercise.sessionSets.every((set) => untouched(exercise, set)) ||
    exercises.filter((item) => item.id === exercise.id).length !== 1
  )
    return []
  const catalog = getCoachCatalog()
  const current = catalog.find((item) => item.id === exercise.id)
  if (!current) return []
  const state = withCoachMemory(createInitialCoachState(), memory)
  const matches = catalog
    .filter(
      (item) =>
        item.movementPattern === current.movementPattern &&
        item.effectiveMechanic === current.effectiveMechanic &&
        item.primaryMuscles.some((muscle) => current.primaryMuscles.includes(muscle)) &&
        !exercises.some((used) => used.id === item.id)
    )
    .map((item) => ({ ...item, tags: item.contraindications }))
  const priority = (item: (typeof matches)[number]) =>
    (state.profile.preferred?.includes(item.id) ? 4 : 0) +
    (item.equipment !== current.equipment ? 2 : 0) +
    (item.coachTier === 'core' ? 1 : 0)
  const choices = filteredPool(
    state,
    matches.sort((a, b) => priority(b) - priority(a))
  )
    .flatMap((item) => exerciseCatalogById.get(item.id) ?? [])
    .slice(0, 5)
  const sessionSets = exercise.sessionSets.map(({ id, setType }) => ({
    id,
    setType,
    completed: false,
    weight: null,
    reps: null,
  }))
  return choices.map((replacement) => ({
    replacement,
    title: 'Switch to ' + replacement.name,
    detail: `Both exercises train your ${replacement.primaryMuscles.join(' and ')} with a similar movement. Keep the set count and choose fresh reps and load after warming up. The original targets will be cleared.`,
    updated: exercises.map((item) =>
      item === exercise
        ? {
            ...replacement,
            sessionId: exercise.sessionId,
            sets: sessionSets.length,
            reps: 0,
            sessionSets,
          }
        : item
    ),
  }))
}
