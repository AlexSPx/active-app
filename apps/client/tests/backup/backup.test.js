jest.mock('expo-crypto', () => ({
  CryptoDigestAlgorithm: { SHA256: 'sha256' },
  digestStringAsync: async (algorithm, text) =>
    require('node:crypto').createHash(algorithm).update(text).digest('hex'),
}))
const { DatabaseSync } = require('node:sqlite')
const {
  encodeBackup,
  decodeBackup,
  capture,
  replace,
  finishRestore,
  maxBackupBytes,
  restoreImpact,
} = require('../../lib/backup')

function profile() {
  const base = { created_at: null, is_deleted: 0 }
  const exercises = JSON.stringify([
    {
      exerciseId: 'press',
      exerciseName: 'Press',
      occurrence: 0,
      warmupSetIndices: [],
      reps: [8],
      weight: [40],
      rir: [2],
    },
  ])
  return {
    owner: 'local:device',
    createdAt: '2026-12-13T00:00:00.000Z',
    user: {
      id: 'local:device',
      username: 'alex',
      email: '',
      firstName: 'Alex',
      lastName: '',
      createdAt: '2026',
      timezone: 'UTC',
      measurements: { weightKg: 70, heightCm: 171 },
      registrationCompleted: true,
    },
    workouts: [
      {
        ...base,
        id: 'w',
        title: 'Lift',
        notes: 'Slow',
        updated_at: null,
        workout_template: JSON.stringify({
          id: 'w',
          createdAt: '2026',
          updatedAt: '2026',
          exercises: [{ exerciseId: 'press', exerciseTitle: 'Press', category: 'STRENGTH' }],
        }),
      },
    ],
    routines: [
      {
        ...base,
        id: 'r',
        name: 'Weekly',
        description: null,
        routine_type: 'SEQUENTIAL',
        pattern: JSON.stringify([{ dayIndex: 1, dayType: 'WORKOUT', workoutId: 'w' }]),
        start_date: null,
        updated_at: null,
        is_active: 1,
      },
    ],
    workout_records: [
      {
        ...base,
        id: 'a',
        workout_id: 'w',
        workout_title: 'Lift',
        notes: 'Done',
        start_time: null,
        exercise_records: exercises,
        local_set_details: exercises,
      },
    ],
    preferences: {
      settings: {
        showRir: true,
        restTimerEnabled: true,
        restTimerDefaultSeconds: 60,
        timeZone: 'UTC',
        theme: 'system',
        colorScheme: 'vibrant',
        bodyWeight: 70,
        height: 171,
        bodyWeightUnit: 'lb',
        heightUnit: 'in',
      },
      widgets: [
        {
          id: 'p',
          exerciseId: 'press',
          exerciseName: 'Press',
          metric: 'volume',
          position: 0,
          createdAt: '2026',
        },
      ],
    },
  }
}

function database() {
  const sql = new DatabaseSync(':memory:')
  sql.exec(`CREATE TABLE workouts(id TEXT PRIMARY KEY, title, notes,updated_at,created_at,is_deleted,workout_template);
 CREATE TABLE routines(id TEXT PRIMARY KEY,name,description,routine_type,pattern,start_date,updated_at,created_at,is_active,is_deleted);
 CREATE TABLE workout_records(id TEXT PRIMARY KEY,workout_id TEXT REFERENCES workouts(id),workout_title,notes,start_time,created_at,exercise_records,local_set_details,is_deleted);
 CREATE TABLE user_profile(id INTEGER PRIMARY KEY,user_json);
 CREATE TABLE migration_metadata(key TEXT PRIMARY KEY,value);`)
  sql.exec(require('../../lib/db/historyIndex').historyMigration)
  const db = {
    getFirstAsync: async (query, ...args) => sql.prepare(query).get(...args),
    getAllAsync: async (query) => sql.prepare(query).all(),
    runAsync: async (query, ...args) => sql.prepare(query).run(...args.flat()),
    withExclusiveTransactionAsync: async (fn) => {
      sql.exec('BEGIN')
      try {
        await fn(db)
        sql.exec('COMMIT')
      } catch (error) {
        sql.exec('ROLLBACK')
        throw error
      }
    },
  }
  return db
}

test('round trip and repeated replacement preserve records, notes, units and linked exercises', async () => {
  const data = profile()
  const db = database()
  for (let n = 0; n < 2; n++) {
    await replace(db, await decodeBackup(await encodeBackup(data)), () => {})
    expect(await db.getAllAsync('SELECT * FROM history_exercises')).toEqual([
      { record_id: 'a', exercise_id: 'press' },
    ])
    const apply = jest.fn()
    await finishRestore(db, apply)
    await finishRestore(db, apply)
    expect(apply).toHaveBeenCalledTimes(1)
    expect(apply).toHaveBeenCalledWith(data.preferences)
    expect(await capture(db, apply.mock.calls[0][0])).toEqual({
      ...data,
      createdAt: expect.any(String),
    })
  }
})

test('interruption before commit rolls back and after commit replays preferences', async () => {
  const db = database()
  const data = profile()
  await replace(db, data, () => {})
  await finishRestore(db, () => {})
  const next = profile()
  next.workouts[0].title = 'Changed'
  const guard = jest
    .fn()
    .mockImplementationOnce(() => {})
    .mockImplementation(() => {
      throw Error('Profile changed')
    })
  await expect(replace(db, next, guard)).rejects.toThrow('Profile changed')
  expect((await capture(db, data.preferences)).workouts).toEqual(data.workouts)
  await replace(db, next, () => {})
  await expect(
    finishRestore(db, async () => {
      throw Error('Interrupted')
    })
  ).rejects.toThrow('Interrupted')
  const apply = jest.fn()
  await finishRestore(db, apply)
  expect(apply).toHaveBeenCalledWith(next.preferences)
  expect((await capture(db, data.preferences)).workouts).toEqual(next.workouts)
})

test('restores Cadence from an older backup as Vibrant', async () => {
  const file = JSON.parse(await encodeBackup(profile()))
  const data = JSON.parse(file.payload)
  data.preferences.settings.colorScheme = 'cadence'
  file.payload = JSON.stringify(data)
  file.sha256 = require('node:crypto').createHash('sha256').update(file.payload).digest('hex')

  const restored = await decodeBackup(JSON.stringify(file))
  expect(restored.preferences.settings.colorScheme).toBe('vibrant')
})

test('rejects truncation, changed content, newer formats and oversized files', async () => {
  const file = await encodeBackup(profile())
  for (const bad of [
    file.slice(0, -1),
    file.replace('Lift', 'Lost'),
    file.replace('"version":1', '"version":2'),
    ' '.repeat(maxBackupBytes + 1),
  ]) {
    await expect(decodeBackup(bad)).rejects.toThrow()
  }
})
test.each([
  (data) => (data.owner = 'account:other'),
  (data) => (data.user.id = 'account:other'),
  (data) => (data.user.timezone = 'bad/zone'),
  (data) => data.workouts.push(data.workouts[0]),
  (data) => (data.workout_records[0].workout_id = 'missing'),
  (data) => (data.routines[0].pattern = data.routines[0].pattern.replace('"w"', '"missing"')),
  (data) => (data.preferences.settings.bodyWeightUnit = 'other'),
  (data) => (data.workouts[0].workout_template = '{}'),
])('rejects invalid profile data before opening a transaction %#', async (mutate) => {
  const data = profile()
  mutate(data)
  const db = { withExclusiveTransactionAsync: jest.fn() }
  await expect(replace(db, data, () => {})).rejects.toThrow()
  expect(db.withExclusiveTransactionAsync).not.toHaveBeenCalled()
})
test('excludes credentials and device attributes from the exported user', async () => {
  const data = profile()
  data.user.token = 'secret'
  data.user.deviceId = 'private'
  expect(await encodeBackup(data)).not.toMatch(/secret|private/)
})

jest.mock('@react-native-async-storage/async-storage', () => ({ multiSet: jest.fn() }))
jest.mock('../../lib/profileStorage', () => ({ flushProfileStoragePersistence: jest.fn() }))
jest.mock('../../features/settings/stores/settingsStore', () => ({
  flushSettingsPersistence: jest.fn(),
  useSettingsStore: { setState: jest.fn() },
}))
jest.mock('../../stores/widgetStore', () => ({ useWidgetStore: { setState: jest.fn() } }))

test('startup retries a failed scoped write without applying it to an account', async () => {
  const { recoverPreferences } = require('../../lib/backupPreferences')
  const storage = require('@react-native-async-storage/async-storage')
  const { getProfileScope } = require('../../lib/profileScope')
  const { useWidgetStore } = require('../../stores/widgetStore')
  const { useSettingsStore } = require('../../features/settings/stores/settingsStore')
  const db = database()
  const data = profile()
  await replace(db, data, () => {})
  await recoverPreferences(db, { ownerId: 'account:other', generation: 1 })
  expect(storage.multiSet).not.toHaveBeenCalled()
  storage.multiSet.mockRejectedValueOnce(Error('No space'))
  await expect(recoverPreferences(db, getProfileScope())).rejects.toThrow('No space')
  expect(useWidgetStore.setState).not.toHaveBeenCalled()
  await recoverPreferences(db, getProfileScope())
  await recoverPreferences(db, getProfileScope())
  expect(storage.multiSet).toHaveBeenCalledTimes(2)
  expect(storage.multiSet.mock.calls[1][0].map(([key]) => key)).toEqual([
    'settings-storage:local%3Adevice',
    'widget-storage:local%3Adevice',
  ])
  expect(useSettingsStore.setState).toHaveBeenCalledWith({
    recentExercises: [],
    favoriteExercises: [],
    ...data.preferences.settings,
  })
  expect(useWidgetStore.setState).toHaveBeenCalledWith({ widgets: data.preferences.widgets })
})

test('preview lists removed names, excludes deleted entries, and treats incoming tombstones as removals', () => {
  const local = profile()
  const incoming = profile()
  incoming.workouts[0].is_deleted = 1
  const lines = restoreImpact(local, incoming)
  expect(lines.find((line) => line.name === 'workouts')).toMatchObject({
    missing: 1,
    current: 1,
    incoming: 0,
    examples: ['Lift'],
  })
  expect(lines.find((line) => line.name === 'routines').missing).toBe(0)
})

test.each(['plates', 'kettlebell', 'none'])(
  'device backups restore the selected %s banner',
  async (bannerId) => {
    const db = database()
    const data = profile()
    const row = data.workouts[0]
    row.workout_template = JSON.stringify({ ...JSON.parse(row.workout_template), bannerId })
    await replace(db, await decodeBackup(await encodeBackup(data)), () => {})
    await finishRestore(db, () => {})
    const restored = await capture(db, data.preferences)
    expect(JSON.parse(restored.workouts[0].workout_template).bannerId).toBe(bannerId)
  }
)
