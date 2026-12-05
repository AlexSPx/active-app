import type { Exercise, Set } from '../../types/workout-session'

import { workoutExerciseGroups } from '../../utils/workoutSupersets'

export function getSessionSetsInOrder(exercises: Exercise[]) {
  return workoutExerciseGroups(exercises).flatMap((group) => {
    const [first, partner] = group
    const rounds = Math.max(first.sets.length, partner?.sets.length ?? 0)
    return Array.from({ length: rounds }, (_, index) =>
      group.flatMap((exercise) => {
        const set = exercise.sets[index]
        return set ? [{ exercise, set, index, group }] : []
      })
    ).flat()
  })
}

export function shouldStartRestAfterSet(exercises: Exercise[], setId: string): boolean {
  const entry = getSessionSetsInOrder(exercises).find(({ set }) => set.id === setId)
  if (!entry || entry.set.completed) return false
  if (entry.group.length === 1) {
    return (
      entry.exercise.category !== 'CARDIO' &&
      entry.exercise.coachPrescription?.sets[0]?.kind !== 'timed'
    )
  }
  return entry.group.every((exercise) => {
    const set = exercise.sets[entry.index]
    return !set || set.id === setId || set.completed
  })
}

export function getRestTimerNextStepText(exercises: Exercise[], activeSetId: string) {
  const sets = getSessionSetsInOrder(exercises)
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
  set: Pick<Set, 'reps' | 'weight' | 'durationSeconds'>,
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
