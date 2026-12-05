import type { Exercise, Set as SessionSet } from '../../types/workout-session'

export function getRestTimerNextStepText(exercises: Exercise[], activeSetId: string) {
  const sets = exercises.flatMap((exercise) =>
    exercise.sets.map((set, index) => ({ exercise, set, index }))
  )
  const activeIndex = sets.findIndex(({ set }) => set.id === activeSetId)
  const nextSet = sets.find(({ set }, index) => index > activeIndex && !set.completed)

  if (nextSet) {
    const noun =
      nextSet.exercise.category === 'CARDIO' ||
      nextSet.exercise.coachPrescription?.sets[0]?.kind === 'timed'
        ? 'interval'
        : 'set'
    return `Next up: ${nextSet.exercise.name}, ${noun} ${nextSet.index + 1}.`
  }

  if (sets.some(({ set }) => !set.completed)) {
    return 'You still have unfinished sets. Continue whenever you are ready.'
  }

  return 'All sets are complete. Finish your workout whenever you are ready.'
}

export function hasSetValues(
  category: string | null,
  set: Pick<SessionSet, 'reps' | 'weight' | 'durationSeconds'>,
  timed = false
) {
  if (category === 'CARDIO' || timed) {
    return (
      set.durationSeconds != null && Number.isFinite(set.durationSeconds) && set.durationSeconds > 0
    )
  }
  return (
    set.reps != null &&
    Number.isFinite(set.reps) &&
    set.reps > 0 &&
    set.weight != null &&
    Number.isFinite(set.weight) &&
    set.weight >= 0
  )
}

export function addSessionSet(
  sets: SessionSet[],
  exerciseId: string,
  setType?: SessionSet['setType'],
  durationSeconds?: number
): SessionSet[] {
  let number = sets.length + 1
  const existingIds = new Set(sets.map((set) => set.id))
  while (existingIds.has(`${exerciseId}-set-${number}`)) number += 1

  const newSet: SessionSet = {
    id: `${exerciseId}-set-${number}`,
    reps: null,
    weight: null,
    completed: false,
    setType,
    durationSeconds,
  }
  const nextWorkingSet =
    setType === 'warmup' ? sets.findIndex((set) => !set.completed && set.setType !== 'warmup') : -1

  return nextWorkingSet < 0
    ? [...sets, newSet]
    : [...sets.slice(0, nextWorkingSet), newSet, ...sets.slice(nextWorkingSet)]
}
