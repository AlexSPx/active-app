import type { SQLiteDatabase } from 'expo-sqlite'
import { digestStringAsync, CryptoDigestAlgorithm } from 'expo-crypto'
import { z } from 'zod'
import { defaultColorScheme } from '../features/settings/appearance/palettes'
import { LOCAL_PROFILE_OWNER, LOCAL_USER_ID } from './profileScope'
import {
  routinePatternItemSchema,
  routineTypeSchema,
  userSchema,
  userNotificationsSchema,
  workoutRecordExerciseSchema,
  workoutTemplateSchema,
} from './schemas/api'
import { workoutBannerIds } from '../types/workoutBanner'

const localTemplate = workoutTemplateSchema.extend({
  bannerId: z.enum(workoutBannerIds).optional(),
})

export const maxBackupBytes = 16 * 1024 * 1024
const id = z.string().min(1).max(512)
const text = z.string().nullable()
const flag = z.union([z.literal(0), z.literal(1)])
const base = { id, created_at: text, is_deleted: flag }
const workout = z.strictObject({
  ...base,
  title: z.string(),
  notes: text,
  updated_at: text,
  workout_template: z.string(),
})
const routine = z.strictObject({
  ...base,
  name: z.string(),
  description: text,
  routine_type: routineTypeSchema,
  pattern: z.string(),
  start_date: text,
  updated_at: text,
  is_active: flag,
})
const record = z.strictObject({
  ...base,
  workout_id: id.nullable(),
  workout_title: z.string(),
  notes: text,
  start_time: text,
  exercise_records: z.string(),
  local_set_details: text,
})
const preferences = z.strictObject({
  settings: z.strictObject({
    recentExercises: z.array(z.string()).max(20).optional(),
    favoriteExercises: z.array(z.string()).optional(),
    showRir: z.boolean(),
    restTimerEnabled: z.boolean(),
    restTimerDefaultSeconds: z.number().int().nonnegative(),
    timeZone: z
      .string()
      .max(128)
      .refine((zone) => {
        try {
          new Intl.DateTimeFormat('en', { timeZone: zone })
          return true
        } catch {
          return false
        }
      }),
    theme: z.enum(['system', 'light', 'dark']),
    colorScheme: z
      .enum([
        'cadence',
        'device',
        'tonal-spot',
        'vibrant',
        'expressive',
        'fruit-salad',
        'rainbow',
        'fidelity',
        'content',
        'neutral',
        'monochrome',
      ])
      .transform((scheme) => (scheme === 'cadence' ? defaultColorScheme : scheme)),
    bodyWeight: z.number().nullable(),
    height: z.number().nullable(),
    bodyWeightUnit: z.enum(['kg', 'lb']),
    heightUnit: z.enum(['cm', 'in']),
  }),
  widgets: z
    .array(
      z.strictObject({
        id,
        exerciseId: id,
        exerciseName: z.string(),
        metric: z.enum(['volume', 'oneRm', 'maxWeight']),
        position: z.number().int().nonnegative(),
        createdAt: z.string(),
      })
    )
    .max(1000),
})
const profile = userSchema.extend({
  id: z.literal(LOCAL_USER_ID),
  timezone: preferences.shape.settings.shape.timeZone.nullable(),
  registrationCompleted: z.literal(true),
  notificationPreferences: userNotificationsSchema.nullish(),
  notificationFrequency: z.number().optional(),
})
const snapshot = z.strictObject({
  owner: z.literal(LOCAL_PROFILE_OWNER),
  createdAt: z.iso.datetime(),
  user: profile,
  workouts: z.array(workout),
  routines: z.array(routine),
  workout_records: z.array(record),
  preferences,
})
export type Snapshot = z.infer<typeof snapshot>
const tables = { workouts: workout, routines: routine, workout_records: record }
const names = Object.keys(tables) as (keyof typeof tables)[]
function unique(rows: { id: string }[]) {
  const ids = new Set(rows.map((row) => row.id))
  if (ids.size !== rows.length) throw Error('Duplicate ID')
  return ids
}
function validate(value: unknown) {
  const data = snapshot.parse(value)
  if (new TextEncoder().encode(JSON.stringify(data.preferences)).length > 1024 * 1024)
    throw Error('Preferences too large')
  const ids = unique(data.workouts)
  const routines = unique(data.routines)
  unique(data.workout_records)
  unique(data.preferences.widgets)
  if (data.user.activeRoutineId && !routines.has(data.user.activeRoutineId))
    throw Error('Missing routine')
  for (const row of data.workouts) localTemplate.parse(JSON.parse(row.workout_template))
  for (const row of data.routines) {
    for (const day of routinePatternItemSchema.array().parse(JSON.parse(row.pattern))) {
      if (
        (day.dayType === 'WORKOUT' && !day.workoutId) ||
        (day.workoutId !== null && !ids.has(day.workoutId))
      )
        throw Error('Missing workout')
    }
  }
  for (const row of data.workout_records) {
    if (row.workout_id !== null && !ids.has(row.workout_id)) throw Error('Missing workout')
    for (const items of [row.exercise_records, row.local_set_details]) {
      if (items !== null) workoutRecordExerciseSchema.array().parse(JSON.parse(items))
    }
  }
  return data
}
const digest = (payload: string) => digestStringAsync(CryptoDigestAlgorithm.SHA256, payload)
export async function encodeBackup(value: Snapshot) {
  const payload = JSON.stringify(validate(value))
  const file = JSON.stringify({
    format: 'active-next',
    version: 1,
    sha256: await digest(payload),
    payload,
  })
  if (new TextEncoder().encode(file).length > maxBackupBytes) throw Error('Backup too large')
  return file
}
export async function decodeBackup(file: string) {
  if (file.length > maxBackupBytes || new TextEncoder().encode(file).length > maxBackupBytes)
    throw Error('Backup too large')
  const manifest = z
    .strictObject({
      format: z.literal('active-next'),
      version: z.literal(1),
      sha256: z.string(),
      payload: z.string(),
    })
    .parse(JSON.parse(file))
  if ((await digest(manifest.payload)) !== manifest.sha256) throw Error('Invalid checksum')
  return validate(JSON.parse(manifest.payload))
}

export async function capture(db: SQLiteDatabase, prefs: unknown) {
  const rows: Record<string, unknown> = {}
  await db.withExclusiveTransactionAsync(async (tx) => {
    for (const name of names)
      rows[name] = await tx.getAllAsync(
        `SELECT ${Object.keys(tables[name].shape).join(',')} FROM ${name}`
      )
    const row = await tx.getFirstAsync<{ user_json: string }>(
      'SELECT user_json FROM user_profile WHERE id=1'
    )
    if (!row) throw Error('Missing profile')
    rows.user = JSON.parse(row.user_json)
  })
  return validate({
    ...rows,
    preferences: prefs,
    owner: LOCAL_PROFILE_OWNER,
    createdAt: new Date().toISOString(),
  })
}

export function restoreImpact(current: Snapshot, incoming: Snapshot) {
  return names.map((name) => {
    const existing = current[name].filter((item) => !item.is_deleted)
    const next = new Set(incoming[name].filter((item) => !item.is_deleted).map((item) => item.id))
    const missing = existing.filter((item) => !next.has(item.id))
    const examples = missing
      .slice(0, 3)
      .map(
        (item) =>
          ('title' in item
            ? item.title
            : 'name' in item
              ? item.name
              : [item.workout_title, item.created_at?.slice(0, 10)].filter(Boolean).join(' · ')
          )
            .trim()
            .slice(0, 64) || 'Untitled'
      )
    return {
      name,
      current: existing.length,
      incoming: next.size,
      missing: missing.length,
      examples,
    }
  })
}

const pending = 'pending-backup-preferences-v1'
export async function replace(db: SQLiteDatabase, input: Snapshot, guard: () => void) {
  const data = validate(input)
  await db.withExclusiveTransactionAsync(async (tx) => {
    guard()
    for (const name of [...names].reverse()) await tx.runAsync('DELETE FROM ' + name)
    for (const name of names) {
      const keys = Object.keys(tables[name].shape)
      const sql = `INSERT INTO ${name} (${keys.join(',')}) VALUES (${keys.map(() => '?').join(',')})`
      for (const row of data[name]) {
        const values: Record<string, string | number | null> = row
        await tx.runAsync(
          sql,
          keys.map((k) => values[k])
        )
      }
    }
    await tx.runAsync(
      'INSERT OR REPLACE INTO user_profile(id,user_json) VALUES(1,?)',
      JSON.stringify(data.user)
    )
    await tx.runAsync(
      'INSERT OR REPLACE INTO migration_metadata(key,value) VALUES(?,?)',
      pending,
      JSON.stringify(data.preferences)
    )
    guard()
  })
}

// The commit and its preferences travel together. Replaying a partially applied write is safe.
export async function finishRestore(
  db: SQLiteDatabase,
  apply: (prefs: z.infer<typeof preferences>) => Promise<void>
) {
  const row = await db.getFirstAsync<{ value: string }>(
    'SELECT value FROM migration_metadata WHERE key=?',
    pending
  )
  if (!row) return
  await apply(preferences.parse(JSON.parse(row.value)))
  await db.runAsync('DELETE FROM migration_metadata WHERE key=? AND value=?', pending, row.value)
}
