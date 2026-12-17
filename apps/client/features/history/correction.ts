import type { SQLiteDatabase } from 'expo-sqlite'
import type { WorkoutRecordExercise } from '../../types/api'
import { LOCAL_PROFILE_OWNER, isCurrentProfile, type ProfileScope } from '../../lib/profileScope'
import { launchFacade } from '../launch/launchFacade'

type Pair = { weight: number; reps: number }
export interface Correction {
  recordId: string
  exerciseIndex: number
  setIndex: number
  exerciseId: string
  before: Pair
  after: Pair
}

export function editableExercise(exercise: WorkoutRecordExercise) {
  // Imported server achievements are authoritative. Never leave them stale or forge
  // a remote update; only local training records with recalculated PRs can change.
  return (
    !!exercise.exerciseId &&
    !exercise.durationSeconds?.length &&
    exercise.weight.length === exercise.reps.length &&
    exercise.achievedOneRmValue == null &&
    exercise.achievedTotalVolumeValue == null &&
    exercise.achievedOneRmSetIndex == null
  )
}
export function reverseCorrection(change: Correction): Correction {
  return { ...change, before: change.after, after: change.before }
}
export function correctedRows(json: string, change: Correction) {
  const { exerciseId, exerciseIndex, setIndex, before, after } = change
  const rows: WorkoutRecordExercise[] = JSON.parse(json)
  const exercise = rows[exerciseIndex]
  const valid = ({ weight, reps }: Pair) =>
    Number.isSafeInteger(reps) &&
    reps > 0 &&
    Number.isFinite(weight) &&
    weight >= 0 &&
    Number.isFinite(weight * reps)
  if (
    !Array.isArray(rows) ||
    !exercise ||
    !editableExercise(exercise) ||
    exercise.exerciseId !== exerciseId ||
    !Number.isSafeInteger(setIndex) ||
    !valid(after) ||
    !valid(before) ||
    exercise.weight[setIndex] !== before.weight ||
    exercise.reps[setIndex] !== before.reps
  )
    throw Error('This set changed. Reopen the record before editing.')
  exercise.weight[setIndex] = after.weight
  exercise.reps[setIndex] = after.reps
  return JSON.stringify(rows)
}

export async function correctDeviceSet(
  db: SQLiteDatabase,
  scope: ProfileScope,
  change: Correction
) {
  function guard() {
    if (
      !isCurrentProfile(scope) ||
      scope.ownerId !== LOCAL_PROFILE_OWNER ||
      launchFacade.sync.queueMode() !== 'local-only' ||
      launchFacade.api.backendMode() !== 'device'
    )
      throw Error('Correction requires a device profile')
  }
  guard()
  await db.withExclusiveTransactionAsync(async (tx) => {
    guard()
    const row = await tx.getFirstAsync<{
      exercise_records: string
      local_set_details: string | null
    }>(
      `SELECT exercise_records, local_set_details FROM workout_records WHERE id=? AND is_deleted=0
       AND is_synced=0 AND synced_at IS NULL AND NOT EXISTS (
         SELECT 1 FROM sync_queue WHERE local_table='workout_records' AND local_id=?
       )`,
      change.recordId,
      change.recordId
    )
    if (!row) throw Error('Not an editable device record')
    const values = correctedRows(row.exercise_records, change)
    const details =
      row.local_set_details == null ? null : correctedRows(row.local_set_details, change)
    const result = await tx.runAsync(
      'UPDATE workout_records SET exercise_records=?, local_set_details=? WHERE id=? AND is_deleted=0',
      values,
      details,
      change.recordId
    )
    if (result.changes !== 1) throw Error('Unable to apply correction')
    guard()
  })
}
