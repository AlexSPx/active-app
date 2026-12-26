import type { Exercise, Set as SessionSet, DropEffort } from '../../types/workout-session'
import { groupSupersetItems } from '../workouts/supersets'

export function getRestTimerNextStepText(exercises: Exercise[], activeSetId: string) {
  const sets: { exercise: Exercise; set: SessionSet; index: number; noun?: 'round' }[] = []
  for (const block of groupSupersetItems(exercises)) {
    if (block.kind === 'superset') {
      const rounds = Math.max(block.items[0].sets.length, block.items[1].sets.length)
      for (let round = 0; round < rounds; round++) {
        for (const exercise of block.items) {
          const set = exercise.sets[round]
          if (set) sets.push({ exercise, set, index: round, noun: 'round' })
        }
      }
    } else {
      for (let index = 0; index < block.item.sets.length; index++) {
        sets.push({ exercise: block.item, set: block.item.sets[index], index })
      }
    }
  }
  const activeIndex = sets.findIndex(({ set }) => set.id === activeSetId)
  const nextSet = sets.find(({ set }, index) => index > activeIndex && !set.completed)

  const next = nextSet ?? sets.find(({ set }) => !set.completed)
  if (!next) return 'Next · Workout complete'
  return `Next · ${next.exercise.name}${next.noun ? ', round ' + (next.index + 1) : ''}`
}

export function isCompleteDrop(
  effort: DropEffort
): effort is DropEffort & { weight: number; reps: number } {
  const { weight, reps } = effort
  return (
    weight != null &&
    Number.isFinite(weight) &&
    weight >= 0 &&
    reps != null &&
    Number.isSafeInteger(reps) &&
    reps > 0
  )
}

export function hasSetValues(
  category: string | null,
  set: Pick<SessionSet, 'reps' | 'weight' | 'durationSeconds' | 'stagedSet'>,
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
    set.weight >= 0 &&
    (set.stagedSet?.technique !== 'drop-set' ||
      (set.stagedSet.efforts.length > 0 && set.stagedSet.efforts.every(isCompleteDrop)))
  )
}

export const EMPTY_DROP: DropEffort = { weight: null, reps: null }

export type NewSessionSetKind = NonNullable<SessionSet['setType']> | 'drop-set' | 'amrap'

export function addSessionSet(
  sets: SessionSet[],
  exerciseId: string,
  kind?: NewSessionSetKind,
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
    setType: kind === 'drop-set' || kind === 'amrap' ? 'working' : kind,
    ...(kind === 'amrap' && { amrap: true }),
    ...(kind === 'drop-set' && {
      stagedSet: { technique: kind, efforts: [EMPTY_DROP] },
    }),
    durationSeconds,
  }
  const nextWorkingSet =
    kind === 'warmup' ? sets.findIndex((set) => !set.completed && set.setType !== 'warmup') : -1

  return nextWorkingSet < 0
    ? [...sets, newSet]
    : [...sets.slice(0, nextWorkingSet), newSet, ...sets.slice(nextWorkingSet)]
}
