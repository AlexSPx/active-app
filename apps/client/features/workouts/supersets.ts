import type { ApiWorkoutExercise, CoachPrescription } from '../../types/api'
import type { WorkoutExercise, WorkoutSet } from '../../types/workout'

type SupersetCandidate = {
  supersetGroup?: string
  category?: string | null
  coachPrescription?: CoachPrescription
}

export type WorkoutDisplayBlock<T> =
  | { kind: 'single'; index: number; item: T }
  | {
      kind: 'superset'
      groupId: string
      letter: string
      label: string
      indices: [number, number]
      items: [T, T]
    }

export function isTimedWorkoutExercise(
  exercise: Pick<SupersetCandidate, 'category' | 'coachPrescription'>
): boolean {
  return exercise.category === 'CARDIO' || exercise.coachPrescription?.sets[0]?.kind === 'timed'
}

export function supersetLetter(groupIndex: number): string {
  let n = Math.max(0, Math.floor(groupIndex))
  let result = ''
  do {
    result = String.fromCharCode(65 + (n % 26)) + result
    n = Math.floor(n / 26) - 1
  } while (n >= 0)
  return result
}

export function groupSupersetItems<T extends SupersetCandidate>(
  items: readonly T[]
): WorkoutDisplayBlock<T>[] {
  const blocks: WorkoutDisplayBlock<T>[] = []
  let groupCount = 0
  let i = 0
  while (i < items.length) {
    const current = items[i]
    const next = items[i + 1]
    if (
      current.supersetGroup &&
      next?.supersetGroup === current.supersetGroup &&
      !isTimedWorkoutExercise(current) &&
      !isTimedWorkoutExercise(next)
    ) {
      const letter = supersetLetter(groupCount++)
      blocks.push({
        kind: 'superset',
        groupId: current.supersetGroup,
        letter,
        label: `Superset ${letter}`,
        indices: [i, i + 1],
        items: [current, next],
      })
      i += 2
      continue
    }
    blocks.push({ kind: 'single', index: i, item: current })
    i += 1
  }
  return blocks
}

// Assign labels before filtering out unlogged exercises so B2 stays B2 even if B1 was skipped.
export function supersetPositions(items: readonly SupersetCandidate[]) {
  const positions = new Map<number, { letter: string; position: number }>()
  for (const block of groupSupersetItems(items)) {
    if (block.kind !== 'superset') continue
    block.indices.forEach((index, i) =>
      positions.set(index, { letter: block.letter, position: i + 1 })
    )
  }
  return positions
}

export function normalizeSupersetGroups<T extends SupersetCandidate>(items: T[]): T[] {
  const validIndices = new Set<number>()
  for (const block of groupSupersetItems(items)) {
    if (block.kind === 'superset') {
      validIndices.add(block.indices[0])
      validIndices.add(block.indices[1])
    }
  }
  let changed = false
  const next = items.map((item, index) => {
    if (item.supersetGroup && !validIndices.has(index)) {
      changed = true
      const { supersetGroup: _dropped, ...rest } = item
      return rest as T
    }
    return item
  })
  return changed ? next : items
}

export function nextSupersetGroupId(items: readonly SupersetCandidate[]): string {
  const used = new Set(items.map((item) => item.supersetGroup).filter(Boolean))
  let n = 1
  while (used.has(`superset-${n}`)) n += 1
  return `superset-${n}`
}

function padDraftSets(sets: WorkoutSet[], targetCount: number): WorkoutSet[] {
  if (sets.length >= targetCount) return sets
  const last = sets[sets.length - 1]
  const fillWeight = last?.weight ?? null
  const fillReps = last?.amrap ? null : (last?.reps ?? null)
  const extra = Array.from(
    { length: targetCount - sets.length },
    (): WorkoutSet => ({
      weight: fillWeight,
      reps: fillReps,
    })
  )
  return [...sets, ...extra]
}

export function canPairExercises(
  exercises: readonly WorkoutExercise[],
  indexA: number,
  indexB: number
): boolean {
  if (
    indexA === indexB ||
    indexA < 0 ||
    indexB < 0 ||
    indexA >= exercises.length ||
    indexB >= exercises.length
  ) {
    return false
  }
  const blocks = groupSupersetItems(exercises)
  const pairedIndices = new Set<number>()
  for (const block of blocks) {
    if (block.kind === 'superset') {
      pairedIndices.add(block.indices[0])
      pairedIndices.add(block.indices[1])
    }
  }
  const a = exercises[indexA]
  const b = exercises[indexB]
  return (
    !pairedIndices.has(indexA) &&
    !pairedIndices.has(indexB) &&
    !isTimedWorkoutExercise(a) &&
    !isTimedWorkoutExercise(b)
  )
}

export function pairExercisesAsSuperset(
  exercises: WorkoutExercise[],
  indexA: number,
  indexB: number
): WorkoutExercise[] {
  if (!canPairExercises(exercises, indexA, indexB)) return exercises
  const groupId = nextSupersetGroupId(exercises)
  const first = exercises[indexA]
  const second = exercises[indexB]
  const rounds = Math.max(1, first.sets.length, second.sets.length)
  const pairedFirst: WorkoutExercise = {
    ...first,
    supersetGroup: groupId,
    sets: padDraftSets(first.sets, rounds),
  }
  const pairedSecond: WorkoutExercise = {
    ...second,
    supersetGroup: groupId,
    sets: padDraftSets(second.sets, rounds),
  }

  const insertAt = Math.min(indexA, indexB)
  const remaining = exercises.filter((_, idx) => idx !== indexA && idx !== indexB)
  const next = [
    ...remaining.slice(0, insertAt),
    pairedFirst,
    pairedSecond,
    ...remaining.slice(insertAt),
  ]
  return normalizeSupersetGroups(next)
}

export function ungroupSuperset(exercises: WorkoutExercise[], groupId: string): WorkoutExercise[] {
  let changed = false
  const next = exercises.map((exercise) => {
    if (exercise.supersetGroup !== groupId) return exercise
    changed = true
    const { supersetGroup: _dropped, ...rest } = exercise
    return rest
  })
  return changed ? next : exercises
}

export function adjustSupersetRounds(
  exercises: WorkoutExercise[],
  groupId: string,
  delta: -1 | 1
): WorkoutExercise[] {
  const members = exercises.filter((exercise) => exercise.supersetGroup === groupId)
  if (members.length !== 2) return exercises
  const currentRounds = Math.max(1, ...members.map((member) => member.sets.length))
  const nextRounds = Math.max(1, currentRounds + delta)
  if (nextRounds === currentRounds) return exercises
  return exercises.map((exercise) => {
    if (exercise.supersetGroup !== groupId) return exercise
    return {
      ...exercise,
      sets:
        nextRounds > exercise.sets.length
          ? padDraftSets(exercise.sets, nextRounds)
          : exercise.sets.slice(0, nextRounds),
    }
  })
}

export function swapSupersetExercises(
  exercises: WorkoutExercise[],
  groupId: string
): WorkoutExercise[] {
  const blocks = groupSupersetItems(exercises)
  const target = blocks.find((block) => block.kind === 'superset' && block.groupId === groupId)
  if (!target || target.kind !== 'superset') return exercises
  const [i, j] = target.indices
  const next = [...exercises]
  ;[next[i], next[j]] = [next[j], next[i]]
  return next
}

export function moveWorkoutBlock(
  exercises: WorkoutExercise[],
  blockStartIndex: number,
  direction: -1 | 1
): WorkoutExercise[] {
  const blocks = groupSupersetItems(exercises)
  const blockIndex = blocks.findIndex((block) =>
    block.kind === 'superset'
      ? block.indices[0] === blockStartIndex
      : block.index === blockStartIndex
  )
  const targetIndex = blockIndex + direction
  if (blockIndex < 0 || targetIndex < 0 || targetIndex >= blocks.length) return exercises
  const reordered = [...blocks]
  ;[reordered[blockIndex], reordered[targetIndex]] = [reordered[targetIndex], reordered[blockIndex]]
  return reordered.flatMap((block) => (block.kind === 'superset' ? block.items : [block.item]))
}

export function summarizeSupersetTarget(
  exercise: Pick<ApiWorkoutExercise, 'reps' | 'amrapSetIndices'>
): string {
  const reps = exercise.reps ?? []
  const amrap = new Set(exercise.amrapSetIndices ?? [])
  if (!reps.length) return ''
  if (reps.every((_, index) => amrap.has(index))) return 'AMRAP'
  const numericReps = reps.filter((value, index) => !amrap.has(index) && value > 0)
  if (!numericReps.length) return ''
  const min = Math.min(...numericReps)
  const max = Math.max(...numericReps)
  return min === max ? `${min} reps` : `${min}–${max} reps`
}

export function summarizeDraftSupersetTarget(sets: readonly WorkoutSet[]): string {
  if (!sets.length) return ''
  if (sets.every((set) => set.amrap)) return 'AMRAP'
  const numericReps = sets
    .filter((set) => !set.amrap && set.reps != null && set.reps > 0)
    .map((set) => set.reps as number)
  if (!numericReps.length) return ''
  const min = Math.min(...numericReps)
  const max = Math.max(...numericReps)
  return min === max ? `${min} reps` : `${min}–${max} reps`
}
