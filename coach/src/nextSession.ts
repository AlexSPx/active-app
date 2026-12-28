import type { ApiWorkoutExercise, ApiWorkoutTemplate, WorkoutRecordExercise } from '../../apps/client/types/api'
import { progressionDecision } from './progressionRule'

export type ProgressionInputs = Record<number, { reserve?: number; nextKg?: number }>

const validRep = (n: number) => Number.isInteger(n) && n > 0 && n <= 100

function reviewLift(
  exercise: ApiWorkoutExercise,
  logged: WorkoutRecordExercise,
  input: ProgressionInputs[number] = {}
) {
  if (
    !Array.isArray(exercise.reps) ||
    !Array.isArray(exercise.weight) ||
    !Array.isArray(logged.reps) ||
    !Array.isArray(logged.weight)
  )
    return
  const prescription = exercise.coachPrescription
  const range = prescription?.guidance?.repetitionsRange
  const warmups = exercise.warmupSetIndices ?? []
  const work = exercise.reps.flatMap((_, i) => (warmups.includes(i) ? [] : [i]))
  const kg = logged.weight[work[0]]
  const low = range?.min ?? exercise.reps[work[0]]
  const high = range?.max ?? low
  if (
    !work.length ||
    !validRep(low) ||
    !validRep(high) ||
    low > high ||
    !Number.isFinite(kg) ||
    kg <= 0 ||
    kg > 600 ||
    exercise.category === 'CARDIO' ||
    exercise.dropSets?.length ||
    exercise.amrapSetIndices?.length ||
    logged.stagedSets?.length ||
    logged.amrapSetIndices?.length ||
    logged.durationSeconds?.length ||
    !logged.warmupSetIndices ||
    logged.warmupSetIndices.length !== warmups.length ||
    warmups.some((i) => !logged.warmupSetIndices?.includes(i)) ||
    exercise.reps.length !== logged.reps.length ||
    exercise.weight.length !== logged.reps.length ||
    logged.weight.length !== logged.reps.length ||
    (prescription && prescription.sets.length !== exercise.reps.length) ||
    work.some((i) => {
      const set = prescription?.sets[i]
      return (
        !validRep(logged.reps[i]) ||
        !validRep(exercise.reps[i]) ||
        exercise.reps[i] < low ||
        exercise.reps[i] > high ||
        exercise.weight[i] !== kg ||
        logged.weight[i] !== kg ||
        (prescription &&
          (set?.kind !== 'strength' ||
            set.load.kind !== 'kilograms' ||
            set.load.value !== kg ||
            set.repetitions !== exercise.reps[i]))
      )
    })
  )
    return

  const completed = work.map((i) => logged.reps[i])
  const efforts = work.map((i) => logged.rir?.[i] ?? null)
  const known = efforts.filter((n) => n !== null)
  const validEffort = (n: number) => Number.isInteger(n) && n >= 0 && n <= 20
  if (!known.every(validEffort)) return
  const needsEffort =
    known.length < work.length && Math.min(...known) >= 2 && Math.min(...completed) >= low
  const reserve = needsEffort
    ? input.reserve != null && validEffort(input.reserve)
      ? Math.min(...known, input.reserve)
      : null
    : known.length
      ? Math.min(...known)
      : null
  const next =
    input.nextKg != null && input.nextKg <= 600 && input.nextKg > kg ? input.nextKg : null
  const decision = progressionDecision(completed, low, high, reserve, kg, next)
  const targetKg = decision === 'increase' ? next! : kg
  const reps = [...exercise.reps]
  if (decision === 'increase') {
    for (const i of work) reps[i] = low
  } else if (decision === 'add_rep') {
    const lowest = Math.min(...completed)
    const addAt = completed.indexOf(lowest)
    work.forEach((i, j) => {
      reps[i] = Math.min(high, completed[j] + Number(j === addAt))
    })
  }
  const changed = targetKg !== kg || work.some((i) => reps[i] !== exercise.reps[i])
  const updated = changed
    ? {
        ...exercise,
        reps,
        weight: exercise.weight.map((weight, i) => (work.includes(i) ? targetKg : weight)),
        ...(prescription && {
          coachPrescription: {
            ...prescription,
            sets: prescription.sets.map((set, i) =>
              work.includes(i)
                ? {
                    ...set,
                    kind: 'strength' as const,
                    repetitions: reps[i],
                    load: { kind: 'kilograms' as const, value: targetKg },
                  }
                : set
            ),
          },
        }),
      }
    : undefined
  return {
    name: exercise.exerciseTitle || logged.exerciseName,
    kg,
    completed,
    needsEffort,
    decision,
    needsWeight: decision === 'need_weight' || decision === 'large_jump' || decision === 'increase',
    targetKg,
    targetReps: work.map((i) => reps[i]),
    updated,
  } as const
}

export function reviewNextSession(
  template: ApiWorkoutTemplate,
  records: WorkoutRecordExercise[],
  inputs: ProgressionInputs = {}
) {
  const exercises = template.exercises
  return exercises.flatMap((exercise, index) => {
    const id = exercise.exerciseId
    const matches = records.filter((record) => record.exerciseId === id)
    if (
      !id ||
      matches.length !== 1 ||
      matches[0].occurrence !== 0 ||
      exercises.filter((item) => item.exerciseId === id).length !== 1
    )
      return []
    const review = reviewLift(exercise, matches[0], inputs[index])
    return review ? [{ ...review, index }] : []
  })
}
