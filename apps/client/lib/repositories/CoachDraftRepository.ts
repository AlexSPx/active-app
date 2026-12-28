import { nextUpdatedAt } from './BaseRepository'
import type { SQLiteDatabase } from 'expo-sqlite'
import { adaptCoachDraft } from '../../../../coach/src/draftAdapter'
import { launchFacade } from '../../features/launch/launchFacade'
import { isCurrentProfile, type ProfileScope } from '../profileScope'
import { syncEngine } from '../sync'
import { validateDraftAgainstState } from '../../../../coach/src/v2/workoutSolver'
import type { CoachState } from '../../../../coach/src/v2/types'
import type { RoutinePatternItem } from '../../types/routine'
import { startOfWeek, toISODate } from '../../utils/date'

export type CoachDraftSaveResult = { workoutIds: string[]; routineId: string | null }

function mondayStartDate(savedAt: Date) {
  const monday = startOfWeek(savedAt)
  const offset = -monday.getTimezoneOffset()
  const hours = String(Math.floor(Math.abs(offset) / 60)).padStart(2, '0')
  const minutes = String(Math.abs(offset) % 60).padStart(2, '0')
  return `${toISODate(monday)}T00:00:00${offset < 0 ? '-' : '+'}${hours}:${minutes}`
}

function localId() {
  return `local_${Date.now().toString(36)}_${Math.random().toString(36).slice(2)}_${Math.random().toString(36).slice(2)}`
}

export class CoachDraftRepository {
  constructor(private readonly db: SQLiteDatabase) {}

  async save(input: {
    revision: string
    draft: unknown
    request: string
    coachState?: CoachState
    scope: ProfileScope
    isAllowed?: () => boolean
  }): Promise<CoachDraftSaveResult> {
    if (!input.revision.trim()) throw new Error('A draft revision is required.')
    if (!input.request?.trim()) throw new Error('The original request is required to save this review.')
    const adapted = adaptCoachDraft(input.draft, launchFacade.api.backendMode())
    const errors = input.coachState ? validateDraftAgainstState(input.coachState, adapted.draft) : []
    if (errors.length) throw new Error(errors.join(' '))
    const draftJson = JSON.stringify(adapted.draft)
    const assertScope = () => {
      if (!isCurrentProfile(input.scope) || input.isAllowed?.() === false)
        throw new Error('Profile changed while saving the draft.')
      if (launchFacade.api.backendMode() !== 'device')
        throw new Error('Coach draft saves are available in device mode.')
      if (launchFacade.sync && launchFacade.sync.queueMode() !== 'local-only')
        throw new Error('Coach draft saves require local-only sync mode.')
    }
    assertScope()
    return syncEngine.withIdRemapLock(async () => {
      assertScope()
      let result: CoachDraftSaveResult | undefined
      await this.db.withTransactionAsync(async () => {
        assertScope()
        const existing = await this.db.getFirstAsync<{ draft_json: string; result_json: string }>(
          'SELECT draft_json, result_json FROM coach_draft_saves WHERE revision = ?',
          input.revision
        )
        assertScope()
        if (existing) {
          if (existing.draft_json !== draftJson)
            throw new Error('This draft revision was already saved with different content.')
          result = JSON.parse(existing.result_json)
          return
        }
        const ids = new Map(adapted.workouts.map((workout) => [workout.ref, localId()]))
        const savedAt = new Date()
        const now = savedAt.toISOString()
        for (const workout of adapted.workouts) {
          const id = ids.get(workout.ref)
          if (!id) throw new Error('Missing workout reference.')
          await this.db.runAsync(
            `INSERT INTO workouts (id, title, notes, created_at, updated_at, workout_template, is_synced)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            id,
            workout.title,
            null,
            now,
            now,
            JSON.stringify({ id, exercises: workout.exercises, ...(workout.coachSchedule ? { coachSchedule: workout.coachSchedule } : {}), createdAt: now, updatedAt: now }),
            0
          )
          assertScope()
        }
        let routineId: string | null = null
        if (adapted.draft.kind === 'routine_draft') {
          const routine = adapted.draft.routine
          const entries =
            routine.type === 'SEQUENTIAL'
              ? routine.days.map((day) => (day.kind === 'rest' ? null : day.workoutRef))
              : routine.workoutRefs
          const pattern: RoutinePatternItem[] = entries.map((ref, index) => ({
            dayIndex: index + 1,
            dayType: ref === null ? 'REST' : 'WORKOUT',
            workoutId: ref === null ? null : (ids.get(ref) ?? null),
          }))
          if (pattern.some((day) => day.dayType === 'WORKOUT' && !day.workoutId))
            throw new Error('Missing routine workout reference.')
          const target = adapted.draft.appendTo
          if (target) {
            const row = await this.db.getFirstAsync<{
              name: string
              updated_at: string | null
              routine_type: string | null
              pattern: string | null
            }>(
              `SELECT name, updated_at, routine_type, pattern FROM routines
               WHERE id = ? AND is_deleted = 0 AND name = ?
               AND COALESCE(updated_at, '') = ?
               AND COALESCE(NULLIF(routine_type, ''), 'SEQUENTIAL') = ?`,
              target.id, target.title, target.updatedAt, routine.type
            )
            const stale = 'This saved routine changed or was deleted. Start a new review.'
            if (!row || row.pattern === null) throw new Error(stale)
            let original: RoutinePatternItem[]
            try {
              original = JSON.parse(row.pattern || '[]')
            } catch {
              throw new Error(stale)
            }
            if (!Array.isArray(original) || JSON.stringify(original) !== target.pattern)
              throw new Error(stale)
            for (const day of original) {
              if (day.dayType === 'WORKOUT' && !await this.db.getFirstAsync(
                'SELECT id FROM workouts WHERE id = ? AND is_deleted = 0', day.workoutId
              )) throw new Error(stale)
            }
            const maxIndex = Math.max(
              original.length,
              ...original.map((day) => (Number.isFinite(day.dayIndex) ? day.dayIndex : 0))
            )
            const combined = [...original, ...pattern.map(day => ({
              ...day, dayIndex: maxIndex + day.dayIndex,
            }))]
            const updated = await this.db.runAsync(
              `UPDATE routines SET pattern = ?, updated_at = ?, is_synced = 0
               WHERE id = ? AND is_deleted = 0 AND name = ? AND updated_at IS ? AND routine_type IS ? AND pattern IS ?`,
              JSON.stringify(combined),
              nextUpdatedAt(target.updatedAt),
              target.id,
              row.name,
              row.updated_at,
              row.routine_type,
              row.pattern
            )
            if (updated.changes !== 1) throw new Error(stale)
            routineId = target.id
          } else {
            routineId = localId()
            await this.db.runAsync(
              `INSERT INTO routines (id, name, description, routine_type, pattern, start_date, created_at, updated_at, is_active, is_synced)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 0)`,
              routineId,
              routine.title,
              null,
              routine.type,
              JSON.stringify(pattern),
              routine.type === 'SEQUENTIAL' && routine.startsOnMonday
                ? mondayStartDate(savedAt)
                : now,
              now,
              now
            )
          }
          assertScope()
        }
        result = { workoutIds: adapted.workouts.map((workout) => ids.get(workout.ref)!), routineId }
        await this.db.runAsync(
          'INSERT INTO coach_draft_saves (revision, draft_json, result_json) VALUES (?, ?, ?)',
          input.revision,
          draftJson,
          JSON.stringify(result)
        )
        assertScope()
      })
      if (!result) throw new Error('Draft save did not complete.')
      return result
    })
  }
}
