import { progressionSql } from '../db/historyIndex'
import type { WorkoutBannerId } from '../../types/workoutBanner'
import type { WorkoutExercise } from '../../types/workout'
/**
 * WorkoutRepository - Centralized data access for workouts & workout records.
 *
 * All reads come from local SQLite.
 * All writes go to local SQLite first, then to the sync queue.
 */
import { BaseRepository, nextUpdatedAt } from './BaseRepository'
import { syncEngine, type SyncJobConfig } from '../sync'
import type {
  ApiExercise,
  ApiWorkout,
  ApiWorkoutTemplate,
  CreateWorkoutRequest,
  TemplateExercise,
  UpdateWorkoutRequest,
  WorkoutRecord,
  WorkoutRecordExercise,
  LocalWorkoutRecordingResult,
  WorkoutRecordRequest,
} from '../../types/api'

// ---------------------------------------------------------------------------
// Internal SQLite row shapes
// ---------------------------------------------------------------------------

interface WorkoutRow {
  id: string
  title: string
  notes: string | null
  created_at: string | null
  updated_at: string | null
  workout_template: string | null
  is_synced: number
  is_deleted?: number
  synced_at: string | null
  server_version: number | null
}

interface WorkoutRecordRow {
  id: string
  workout_id: string | null
  workout_title: string
  notes: string | null
  created_at: string
  start_time: string | null
  exercise_records: string | null
  local_set_details: string | null
  is_synced: number
  synced_at: string | null
}

// ---------------------------------------------------------------------------
// Repository
// ---------------------------------------------------------------------------

function requiredTarget(value: number | null | undefined): number {
  if (value == null || !Number.isFinite(value)) throw new Error('Missing workout target.')
  return value
}

export class WorkoutRepository extends BaseRepository {
  // -------------------------------------------------------------------------
  // Workouts — Reads
  // -------------------------------------------------------------------------

  async getAll(): Promise<ApiWorkout[]> {
    const rows = await this.queryAll<WorkoutRow>(
      'SELECT * FROM workouts WHERE is_deleted = 0 ORDER BY created_at DESC'
    )
    return rows.map(this.rowToWorkout)
  }

  async getById(id: string): Promise<ApiWorkout | null> {
    const row = await this.queryFirst<WorkoutRow>(
      'SELECT * FROM workouts WHERE id = ? AND is_deleted = 0',
      id
    )
    return row ? this.rowToWorkout(row) : null
  }

  // -------------------------------------------------------------------------
  // Workouts — Writes
  // -------------------------------------------------------------------------

  async create(
    workout: CreateWorkoutRequest,
    selectedExercises: (ApiExercise &
      Partial<Pick<WorkoutExercise, 'sets' | 'coachPrescription' | 'supersetGroup'>>)[],
    bannerId?: WorkoutBannerId
  ): Promise<ApiWorkout> {
    return this.commitMutation(() => this.insertWorkout(workout, selectedExercises, bannerId))
  }

  async insertWorkout(
    workout: CreateWorkoutRequest,
    selectedExercises: (ApiExercise &
      Partial<Pick<WorkoutExercise, 'sets' | 'coachPrescription' | 'supersetGroup'>>)[],
    bannerId?: WorkoutBannerId
  ): Promise<{ value: ApiWorkout; job: SyncJobConfig }> {
    const localId = this.generateLocalId()
    const now = new Date().toISOString()

    const templatePayload: ApiWorkoutTemplate = {
      id: localId,
      bannerId,
      exercises: this.withExerciseMetadata(workout.template.exercises, selectedExercises),
      createdAt: now,
      updatedAt: now,
    }

    await this.db.runAsync(
      `INSERT INTO workouts (id, title, notes, created_at, updated_at, workout_template, is_synced)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      localId,
      workout.title || '',
      workout.notes || null,
      now,
      now,
      JSON.stringify(templatePayload),
      0
    )

    return {
      value: this.rowToWorkout({
        id: localId,
        title: workout.title || '',
        notes: workout.notes || null,
        created_at: now,
        updated_at: now,
        workout_template: JSON.stringify(templatePayload),
        is_synced: 0,
        synced_at: null,
        server_version: null,
      }),
      job: {
        apiMethod: 'createWorkout',
        payload: workout,
        localTable: 'workouts',
        localId,
      },
    }
  }

  async update(
    workoutId: string,
    payload: UpdateWorkoutRequest,
    selectedExercises: (ApiExercise &
      Partial<Pick<WorkoutExercise, 'sets' | 'coachPrescription' | 'supersetGroup'>>)[],
    bannerId?: WorkoutBannerId
  ): Promise<void> {
    return this.commitMutation(async (tx) => {
      const resolvedWorkoutId = syncEngine.resolveId('workouts', workoutId)
      const row = await tx.getFirstAsync<WorkoutRow>(
        'SELECT * FROM workouts WHERE id = ?',
        resolvedWorkoutId
      )
      const requestPayload: UpdateWorkoutRequest =
        row?.server_version == null ? payload : { ...payload, baseVersion: row.server_version }
      const now = nextUpdatedAt(row?.updated_at || row?.created_at)
      const sets: string[] = []
      const vals: any[] = []

      if (payload.title) {
        sets.push('title = ?')
        vals.push(payload.title)
      }
      if (payload.notes !== undefined) {
        sets.push('notes = ?')
        vals.push(payload.notes || null)
      }
      if (payload.template) {
        const current = row ? this.rowToWorkout(row) : null
        sets.push('workout_template = ?')
        vals.push(
          JSON.stringify({
            id: current?.workoutTemplate.id || resolvedWorkoutId,
            bannerId: bannerId ?? current?.workoutTemplate.bannerId,
            exercises: this.withExerciseMetadata(payload.template.exercises, selectedExercises),
            createdAt: current?.workoutTemplate.createdAt || now,
            updatedAt: now,
          })
        )
      } else if (bannerId !== undefined) {
        // A visual change must not rebuild exercises from the editor, drop Coach
        // metadata, or publish a version-only update to the strict remote API.
        if (!row?.workout_template || row.is_deleted) throw new Error('Workout not found')
        const stored = JSON.parse(row.workout_template)
        if (!Array.isArray(stored?.exercises)) throw new Error('Invalid workout template')
        const template = JSON.stringify({ ...stored, bannerId })
        if (!sets.length) {
          await tx.runAsync(
            'UPDATE workouts SET workout_template = ? WHERE id = ?',
            template,
            resolvedWorkoutId
          )
          return { value: undefined, job: null }
        }
        sets.push('workout_template = ?')
        vals.push(template)
      }

      sets.push('is_synced = ?')
      vals.push(0)
      sets.push('updated_at = ?')
      vals.push(now)
      vals.push(resolvedWorkoutId) // for WHERE clause

      if (sets.length > 2) {
        // More than just is_synced + updated_at
        await tx.runAsync(`UPDATE workouts SET ${sets.join(', ')} WHERE id = ?`, ...vals)
      }

      return {
        value: undefined,
        job: {
          apiMethod: 'updateWorkout',
          payload: [resolvedWorkoutId, requestPayload],
        },
      }
    })
  }

  async delete(id: string): Promise<void> {
    return this.commitMutation(async (tx) => {
      const resolvedId = syncEngine.resolveId('workouts', id)
      const row = await tx.getFirstAsync<Pick<WorkoutRow, 'server_version'>>(
        'SELECT server_version FROM workouts WHERE id = ?',
        resolvedId
      )
      await tx.runAsync('UPDATE workouts SET is_deleted = 1 WHERE id = ?', resolvedId)
      const routines = await tx.getAllAsync<{
        id: string
        pattern: string | null
        updated_at: string | null
      }>('SELECT id, pattern, updated_at FROM routines WHERE is_deleted = 0')
      for (const routine of routines) {
        if (!routine.pattern) continue
        let pattern: { workoutId: string | null }[]
        try {
          pattern = JSON.parse(routine.pattern)
        } catch {
          continue
        }
        if (!pattern.some((day) => day.workoutId === resolvedId)) continue
        await tx.runAsync(
          'UPDATE routines SET pattern = ?, updated_at = ? WHERE id = ?',
          JSON.stringify(
            pattern.map((day) =>
              day.workoutId === resolvedId ? { ...day, dayType: 'REST', workoutId: null } : day
            )
          ),
          nextUpdatedAt(routine.updated_at),
          routine.id
        )
      }

      return {
        value: undefined,
        job: {
          apiMethod: 'deleteWorkout',
          payload:
            row?.server_version == null
              ? [resolvedId]
              : { id: resolvedId, baseVersion: row.server_version },
        },
      }
    })
  }

  // -------------------------------------------------------------------------
  // Workout Records — Reads
  // -------------------------------------------------------------------------

  async getProgressionRecords(exerciseId: string): Promise<WorkoutRecord[]> {
    const rows = await this.queryAll<WorkoutRecordRow>(progressionSql, exerciseId)
    return rows.map(this.rowToRecord)
  }

  async getAllRecords(): Promise<WorkoutRecord[]> {
    const rows = await this.queryAll<WorkoutRecordRow>(
      'SELECT * FROM workout_records WHERE is_deleted = 0 ORDER BY created_at DESC'
    )
    return rows.map(this.rowToRecord)
  }

  // -------------------------------------------------------------------------
  // Workout Records — Writes
  // -------------------------------------------------------------------------

  /**
   * Record a completed workout. Saves locally first, then queues for server sync.
   * Returns the locally saved record; server-only streak data arrives separately.
   */
  async recordWorkout(
    request: WorkoutRecordRequest,
    workoutTitle: string,
    recordId?: string
  ): Promise<LocalWorkoutRecordingResult> {
    return this.commitMutation(async (tx) => {
      if (recordId) {
        const existing = await tx.getFirstAsync<WorkoutRecordRow>(
          'SELECT * FROM workout_records WHERE id = ?',
          syncEngine.resolveId('workout_records', recordId)
        )
        if (existing) {
          return { value: { kind: 'local', workoutRecord: this.rowToRecord(existing) }, job: null }
        }
      }
      const recordRequest = {
        ...request,
        exerciseRecords: request.exerciseRecords.map(
          ({
            exerciseName: _name,
            occurrence: _occurrence,
            superset: _superset,
            warmupSetIndices: _warmups,
            rir: _rir,
            amrapSetIndices: _amrap,
            stagedSets: _stagedSets,
            ...exercise
          }) => exercise
        ),
        workoutId: syncEngine.resolveId('workouts', request.workoutId),
      }
      const workout = await tx.getFirstAsync<{
        is_deleted: number
        workout_template: string | null
      }>('SELECT is_deleted, workout_template FROM workouts WHERE id = ?', recordRequest.workoutId)
      if (!workout || workout.is_deleted) throw new Error('Cannot record a deleted workout')
      let exercises: ApiWorkoutTemplate['exercises'] = []
      try {
        exercises = JSON.parse(workout.workout_template || '{}').exercises || []
      } catch {
        // Legacy records can have malformed templates; the exercise ID remains a useful label.
      }
      const localId = recordId ?? this.generateLocalId()
      const now = new Date().toISOString()
      const parsedStartTime = recordRequest.startTime ? new Date(recordRequest.startTime) : null
      const localStartTime =
        parsedStartTime && !Number.isNaN(parsedStartTime.getTime())
          ? parsedStartTime.toISOString()
          : recordRequest.startTime

      // Build the exercise records array for local storage
      const exerciseRecords: WorkoutRecordExercise[] = request.exerciseRecords.map((er) => ({
        exerciseId: er.exerciseId,
        ...(er.superset ? { superset: er.superset } : {}),
        ...(er.occurrence != null ? { occurrence: er.occurrence } : {}),
        ...(er.warmupSetIndices ? { warmupSetIndices: er.warmupSetIndices } : {}),
        exerciseName:
          er.exerciseName ||
          exercises.find((exercise) => exercise.exerciseId === er.exerciseId)?.exerciseTitle ||
          er.exerciseId,
        ...(er.rir ? { rir: er.rir } : {}),
        ...(er.amrapSetIndices?.length ? { amrapSetIndices: er.amrapSetIndices } : {}),
        ...(er.stagedSets?.length ? { stagedSets: er.stagedSets } : {}),
        reps: er.reps,
        weight: er.weight,
        durationSeconds: er.durationSeconds || null,
        notes: er.notes || null,
      }))

      const localSetDetails = exerciseRecords.some(
        (exercise) =>
          exercise.superset ||
          exercise.occurrence != null ||
          exercise.warmupSetIndices ||
          exercise.rir ||
          exercise.amrapSetIndices?.length ||
          exercise.stagedSets?.length
      )
        ? JSON.stringify(exerciseRecords)
        : null
      await tx.runAsync(
        `INSERT INTO workout_records (id, workout_id, workout_title, notes, created_at, start_time, exercise_records, is_synced, local_set_details)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        localId,
        recordRequest.workoutId,
        workoutTitle,
        request.notes || null,
        now,
        localStartTime || null,
        JSON.stringify(exerciseRecords),
        0,
        localSetDetails
      )

      // Return a local-shaped response for the UI
      const localRecord: WorkoutRecord = {
        id: localId,
        workoutId: recordRequest.workoutId,
        workoutTitle,
        notes: request.notes || null,
        createdAt: now,
        startTime: localStartTime,
        exerciseRecords,
      }

      return {
        value: {
          kind: 'local',
          workoutRecord: localRecord,
        },
        job: {
          apiMethod: 'recordWorkout',
          payload: recordRequest,
          localTable: 'workout_records',
          localId,
        },
      }
    })
  }

  async deleteRecord(id: string): Promise<void> {
    return this.commitMutation(async (tx) => {
      const resolvedId = syncEngine.resolveId('workout_records', id)
      await tx.runAsync('UPDATE workout_records SET is_deleted = 1 WHERE id = ?', resolvedId)

      return {
        value: undefined,
        job: {
          apiMethod: 'deleteWorkoutRecord',
          payload: [resolvedId],
        },
      }
    })
  }

  // -------------------------------------------------------------------------
  // Server Hydration
  // -------------------------------------------------------------------------

  /**
   * UPSERT server data into local SQLite.
   * Called after successful sync or on initial app load when online.
   */
  async hydrateWorkouts(serverWorkouts: ApiWorkout[]): Promise<void> {
    if (serverWorkouts.length === 0) return
    const syncedAt = new Date().toISOString()
    await this.db.withTransactionAsync(async () => {
      for (const w of serverWorkouts) {
        let templateToStore = w.workoutTemplate
        const existing = await this.queryFirst<Pick<WorkoutRow, 'is_deleted' | 'workout_template'>>(
          'SELECT is_deleted, workout_template FROM workouts WHERE id = ?',
          w.id
        )
        if (existing && !existing.is_deleted && existing.workout_template) {
          try {
            const localTemplate = JSON.parse(existing.workout_template) as ApiWorkoutTemplate
            const localExercises = Array.isArray(localTemplate?.exercises)
              ? localTemplate.exercises
              : null
            if (
              localExercises &&
              localExercises.length === templateToStore.exercises.length &&
              localExercises.every(
                (ex, idx) => ex.exerciseId === templateToStore.exercises[idx]?.exerciseId
              ) &&
              localExercises.some((ex) => ex.supersetGroup)
            ) {
              templateToStore = {
                ...templateToStore,
                exercises: templateToStore.exercises.map((ex, idx) =>
                  localExercises[idx]?.supersetGroup
                    ? { ...ex, supersetGroup: localExercises[idx].supersetGroup }
                    : ex
                ),
              }
            }
          } catch {
            // Ignore malformed local template JSON during hydration.
          }
        }
        await this.run(
          `INSERT INTO workouts (id, title, notes, created_at, updated_at, workout_template, is_synced, synced_at, server_version)
           SELECT ?, ?, ?, ?, ?, ?, 1, ?, ? WHERE NOT EXISTS
             (SELECT 1 FROM workouts WHERE id = ? AND is_deleted = 1)
           ON CONFLICT(id) DO UPDATE SET
             title = excluded.title,
             notes = excluded.notes,
             updated_at = excluded.updated_at,
             workout_template = CASE WHEN json_valid(workouts.workout_template)
               THEN json_patch(excluded.workout_template,
                 json_object('bannerId', json_extract(workouts.workout_template, '$.bannerId')))
               ELSE excluded.workout_template END,
             server_version = excluded.server_version,
             is_synced = 1,
             synced_at = excluded.synced_at WHERE workouts.is_deleted = 0`,
          w.id,
          w.title,
          w.notes || null,
          w.createdAt,
          w.updatedAt,
          JSON.stringify(templateToStore),
          syncedAt,
          w.version ?? null,
          w.id
        )
      }
    })
  }

  async hydrateRecords(serverRecords: WorkoutRecord[]): Promise<void> {
    if (serverRecords.length === 0) return
    const syncedAt = new Date().toISOString()
    await this.db.withTransactionAsync(async () => {
      for (const r of serverRecords) {
        await this.run(
          `INSERT INTO workout_records (id, workout_id, workout_title, notes, created_at, start_time, exercise_records, is_synced, synced_at)
           SELECT ?, ?, ?, ?, ?, ?, ?, 1, ? WHERE NOT EXISTS
             (SELECT 1 FROM workout_records WHERE id = ? AND is_deleted = 1)
           ON CONFLICT(id) DO UPDATE SET
             workout_id = excluded.workout_id,
             workout_title = excluded.workout_title,
             notes = excluded.notes,
             exercise_records = excluded.exercise_records,
             is_synced = 1,
             synced_at = excluded.synced_at WHERE workout_records.is_deleted = 0`,
          r.id,
          r.workoutId,
          r.workoutTitle,
          r.notes || null,
          r.createdAt,
          r.startTime || null,
          JSON.stringify(r.exerciseRecords),
          syncedAt,
          r.id
        )
      }
    })
  }

  // -------------------------------------------------------------------------
  // Row Mappers
  // -------------------------------------------------------------------------

  private rowToWorkout = (row: WorkoutRow): ApiWorkout => {
    const createdAt = row.created_at || ''
    let template: ApiWorkoutTemplate
    try {
      template = JSON.parse(row.workout_template || '{}')
    } catch {
      template = { id: row.id, exercises: [], createdAt, updatedAt: createdAt }
    }

    template = {
      ...template,
      exercises: (template.exercises || []).map((exercise) => ({
        ...exercise,
        exerciseTitle: exercise.exerciseTitle?.trim() || exercise.exerciseId.replace(/_/g, ' '),
      })),
    }

    return {
      id: row.id,
      title: row.title,
      notes: row.notes,
      createdAt,
      updatedAt: row.updated_at || createdAt,
      workoutTemplate: template,
      version: row.server_version ?? undefined,
    }
  }

  private withExerciseMetadata(
    templateExercises: TemplateExercise[],
    selectedExercises: (ApiExercise &
      Partial<Pick<WorkoutExercise, 'sets' | 'coachPrescription' | 'supersetGroup'>>)[]
  ): ApiWorkoutTemplate['exercises'] {
    const exercisesById = new Map(selectedExercises.map((exercise) => [exercise.id, exercise]))
    return templateExercises.map((exercise, index) => {
      const byPosition = selectedExercises[index]
      const details =
        byPosition?.id === exercise.exerciseId ? byPosition : exercisesById.get(exercise.exerciseId)
      if (!details) throw new Error(`Missing selected exercise: ${exercise.exerciseId}`)

      return {
        exerciseId: exercise.exerciseId,
        exerciseTitle: details.name,
        notes: exercise.notes ?? null,
        ...(details.supersetGroup ? { supersetGroup: details.supersetGroup } : {}),
        reps: exercise.reps || [],
        weight: exercise.weight || [],
        ...(exercise.warmupSetIndices?.length
          ? { warmupSetIndices: exercise.warmupSetIndices }
          : {}),
        ...(exercise.amrapSetIndices?.length ? { amrapSetIndices: exercise.amrapSetIndices } : {}),
        ...(exercise.dropSets?.length ? { dropSets: exercise.dropSets } : {}),
        durationSeconds: exercise.durationSeconds || null,
        category: details.category,
        primaryMuscles: details.primaryMuscles,
        secondaryMuscles: details.secondaryMuscles,
        ...(details.coachPrescription && details.sets
          ? {
              coachPrescription: {
                guidance: details.coachPrescription.guidance,
                sets: details.sets.map((set) =>
                  details.coachPrescription?.sets[0]?.kind === 'timed'
                    ? {
                        kind: 'timed' as const,
                        durationSeconds: requiredTarget(set.durationSeconds),
                      }
                    : {
                        kind: 'strength' as const,
                        repetitions: requiredTarget(set.reps),
                        load:
                          set.coachBodyweight && set.weight === 0
                            ? { kind: 'bodyweight' as const }
                            : { kind: 'kilograms' as const, value: requiredTarget(set.weight) },
                      }
                ),
              },
            }
          : {}),
      }
    })
  }

  private rowToRecord = (row: WorkoutRecordRow): WorkoutRecord => {
    let exerciseRecords: WorkoutRecordExercise[] = []
    try {
      exerciseRecords = JSON.parse(row.exercise_records || '[]')
      if (row.local_set_details) {
        const localExercises: WorkoutRecordExercise[] = JSON.parse(row.local_set_details)
        exerciseRecords = exerciseRecords.map((exercise) => {
          const index = localExercises.findIndex(
            (local) =>
              local.exerciseId === exercise.exerciseId &&
              (exercise.occurrence == null || local.occurrence === exercise.occurrence) &&
              JSON.stringify(local.durationSeconds ?? []) ===
                JSON.stringify(exercise.durationSeconds ?? []) &&
              local.reps.length === exercise.reps.length &&
              local.reps.every(
                (reps, set) =>
                  reps === exercise.reps[set] && local.weight[set] === exercise.weight[set]
              )
          )
          if (index < 0) return exercise
          const [local] = localExercises.splice(index, 1)
          return {
            ...exercise,
            ...(local.superset ? { superset: local.superset } : {}),
            ...(local.occurrence != null ? { occurrence: local.occurrence } : {}),
            ...(local.warmupSetIndices ? { warmupSetIndices: local.warmupSetIndices } : {}),
            ...(!exercise.stagedSets && local.stagedSets ? { stagedSets: local.stagedSets } : {}),
            ...(!exercise.rir && local.rir ? { rir: local.rir } : {}),
            ...(!exercise.amrapSetIndices && local.amrapSetIndices
              ? { amrapSetIndices: local.amrapSetIndices }
              : {}),
          }
        })
      }
    } catch {
      exerciseRecords = []
    }

    return {
      id: row.id,
      workoutId: row.workout_id,
      workoutTitle: row.workout_title,
      notes: row.notes,
      createdAt: row.created_at,
      startTime: row.start_time || undefined,
      exerciseRecords,
    }
  }
}
