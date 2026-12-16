let mockLegacyDb

jest.mock('expo-sqlite', () => ({
  openDatabaseAsync: jest.fn(async () => mockLegacyDb),
}))

const { openDatabaseAsync } = require('expo-sqlite')
const { migrateDbIfNeeded } = require('../../lib/db/migrations')

const tableNames = ['workouts', 'workout_records', 'routines', 'sync_queue', 'id_remaps']

function rowKey(table, row) {
  return table === 'id_remaps' ? `${row.table_name}:${row.old_id}` : row.id
}

class FakeDb {
  constructor(path, rows = {}) {
    this.databasePath = path
    this.userVersion = 0
    this.rows = Object.fromEntries(tableNames.map((table) => [table, new Map()]))
    this.metadata = new Map()
    this.failCopyTable = null
    this.foreignKeysEnabled = false

    for (const [table, values] of Object.entries(rows)) {
      for (const row of values) this.rows[table].set(rowKey(table, row), { ...row })
    }
  }

  async execAsync(sql) {
    if (sql.includes('PRAGMA foreign_keys = OFF')) this.foreignKeysEnabled = false
    if (sql.includes('PRAGMA foreign_keys = ON')) this.foreignKeysEnabled = true
    for (const [, version] of sql.matchAll(/PRAGMA user_version\s*=\s*(\d+)/g)) {
      this.userVersion = Number(version)
    }
  }

  async getFirstAsync(sql, ...params) {
    if (sql === 'PRAGMA user_version') return { user_version: this.userVersion }
    if (sql.startsWith('SELECT value FROM migration_metadata')) {
      const value = this.metadata.get(params[0])
      return value == null ? null : { value }
    }
    const countTable = sql.match(/SELECT COUNT\(\*\) AS count FROM (\w+)/)
    if (countTable) return { count: this.rows[countTable[1]].size }
    throw new Error(`Unsupported getFirstAsync SQL: ${sql}`)
  }

  async getAllAsync(sql) {
    if (sql === 'PRAGMA table_info(sync_queue)') return [{ name: 'idempotency_key' }]
    const table = sql.match(/SELECT \* FROM (\w+)/)?.[1]
    if (!table) throw new Error(`Unsupported getAllAsync SQL: ${sql}`)
    return Array.from(this.rows[table].values(), (row) => ({ ...row }))
  }

  async runAsync(sql, ...params) {
    if (sql === 'INSERT OR IGNORE INTO migration_metadata (key, value) VALUES (?, ?)') {
      if (!this.metadata.has(params[0])) this.metadata.set(params[0], params[1])
      return
    }
    if (sql === 'INSERT INTO migration_metadata (key, value) VALUES (?, ?)') {
      this.metadata.set(params[0], params[1])
      return
    }

    const insert = sql.match(/INSERT OR IGNORE INTO (\w+) \((.+)\) VALUES \(/)
    if (insert) {
      const [, table, columnList] = insert
      if (this.failCopyTable === table) throw new Error(`copy failed: ${table}`)
      const columns = Array.from(columnList.matchAll(/"([^"]+)"/g), ([, column]) => column)
      const values = params[0]
      const row = Object.fromEntries(columns.map((column, index) => [column, values[index]]))
      if (
        table === 'workout_records' &&
        this.foreignKeysEnabled &&
        !this.rows.workouts.has(row.workout_id)
      ) {
        throw new Error('foreign key constraint failed')
      }
      const key = rowKey(table, row)
      if (!this.rows[table].has(key)) this.rows[table].set(key, row)
      return
    }
    throw new Error(`Unsupported runAsync SQL: ${sql}`)
  }

  async withTransactionAsync(operation) {
    const rowsBefore = Object.fromEntries(
      tableNames.map((table) => [
        table,
        new Map(Array.from(this.rows[table], ([key, row]) => [key, { ...row }])),
      ])
    )
    const metadataBefore = new Map(this.metadata)
    const versionBefore = this.userVersion
    try {
      await operation()
    } catch (error) {
      this.rows = rowsBefore
      this.metadata = metadataBefore
      this.userVersion = versionBefore
      throw error
    }
  }

  async withExclusiveTransactionAsync(operation) {
    await this.withTransactionAsync(() => operation(this))
  }

  async closeAsync() {}
}

function legacyRows() {
  return {
    workouts: [{ id: 'workout-1', title: 'A', is_synced: 0 }],
    workout_records: [
      { id: 'record-1', workout_id: 'workout-1', workout_title: 'A' },
      { id: 'orphan-record', workout_id: 'server-workout', workout_title: 'Server workout' },
    ],
    routines: [{ id: 'routine-1', name: 'Routine', is_synced: 0 }],
    sync_queue: [
      {
        id: 'queue-1',
        endpoint: '/workouts',
        method: 'POST',
        payload: '{"id":"workout-1"}',
        local_table: 'workouts',
        local_id: 'workout-1',
        idempotency_key: 'queue-key',
        created_at: '2026-01-01 00:00:00',
        status: 'failed',
        retry_count: 3,
        error_message: 'offline',
      },
    ],
    id_remaps: [{ table_name: 'workouts', old_id: 'old-1', new_id: 'new-1' }],
  }
}

function rowCounts(db) {
  return Object.fromEntries(tableNames.map((table) => [table, db.rows[table].size]))
}

describe('migrateDbIfNeeded', () => {
  beforeEach(() => {
    mockLegacyDb = new FakeDb('active.db', legacyRows())
    openDatabaseAsync.mockClear()
  })

  it('copies the assigned legacy rows and stays idempotent across restart', async () => {
    const target = new FakeDb('profile-account%3Aalice.db')

    await migrateDbIfNeeded(target, { ownerId: 'account:alice', legacyOwnerId: 'account:alice' })
    expect(rowCounts(target)).toEqual({
      workouts: 1,
      workout_records: 2,
      routines: 1,
      sync_queue: 1,
      id_remaps: 1,
    })
    expect(target.rows.sync_queue.get('queue-1')).toMatchObject({
      status: 'failed',
      retry_count: 3,
      idempotency_key: 'queue-key',
      error_message: 'offline',
    })
    expect(target.rows.workout_records.has('orphan-record')).toBe(true)
    expect(target.foreignKeysEnabled).toBe(true)
    expect(mockLegacyDb.metadata.get('legacy_active_db_owner')).toBe('account:alice')
    expect(target.metadata.get('legacy_active_db_import_owner')).toBe('account:alice')

    await migrateDbIfNeeded(target, { ownerId: 'account:alice', legacyOwnerId: 'account:alice' })
    expect(rowCounts(target)).toEqual({
      workouts: 1,
      workout_records: 2,
      routines: 1,
      sync_queue: 1,
      id_remaps: 1,
    })
    expect(openDatabaseAsync).toHaveBeenCalledTimes(1)

    const bobTarget = new FakeDb('profile-account%3Abob.db')
    await migrateDbIfNeeded(bobTarget, { ownerId: 'account:bob', legacyOwnerId: 'account:bob' })
    expect(rowCounts(bobTarget).workouts).toBe(0)
    expect(mockLegacyDb.metadata.get('legacy_active_db_owner')).toBe('account:alice')
  })

  it('locks discovered data as unknown and refuses a later account claim', async () => {
    const target = new FakeDb('profile-account%3Abob.db')

    await migrateDbIfNeeded(target, { ownerId: 'account:bob', legacyOwnerId: null })
    expect(mockLegacyDb.metadata.get('legacy_active_db_owner')).toBe('unknown')
    expect(rowCounts(mockLegacyDb)).toEqual({
      workouts: 1,
      workout_records: 2,
      routines: 1,
      sync_queue: 1,
      id_remaps: 1,
    })
    expect(rowCounts(target)).toEqual({
      workouts: 0,
      workout_records: 0,
      routines: 0,
      sync_queue: 0,
      id_remaps: 0,
    })

    await migrateDbIfNeeded(target, { ownerId: 'account:bob', legacyOwnerId: 'account:bob' })
    expect(rowCounts(target).workouts).toBe(0)
    expect(mockLegacyDb.metadata.get('legacy_active_db_owner')).toBe('unknown')
  })

  it('records completion when legacy db is empty or owned by another user so future starts skip opening active.db', async () => {
    mockLegacyDb = new FakeDb('active.db')
    const freshTarget = new FakeDb('profile-local%3Adevice.db')

    await migrateDbIfNeeded(freshTarget, { ownerId: 'local:device', legacyOwnerId: null })
    expect(freshTarget.metadata.get('legacy_active_db_import_owner')).toBe('local:device')
    expect(openDatabaseAsync).toHaveBeenCalledTimes(1)

    await migrateDbIfNeeded(freshTarget, { ownerId: 'local:device', legacyOwnerId: null })
    expect(openDatabaseAsync).toHaveBeenCalledTimes(1)

    await expect(
      migrateDbIfNeeded(freshTarget, { ownerId: 'account:other', legacyOwnerId: null })
    ).rejects.toThrow('Database import belongs to local:device, not account:other')
  })

  it('rolls back a failed copy while retaining the owner claim for retry', async () => {
    const target = new FakeDb('profile-account%3Aalice.db')
    target.failCopyTable = 'routines'

    await expect(
      migrateDbIfNeeded(target, { ownerId: 'account:alice', legacyOwnerId: 'account:alice' })
    ).rejects.toThrow('copy failed: routines')
    expect(mockLegacyDb.metadata.get('legacy_active_db_owner')).toBe('account:alice')
    expect(rowCounts(target)).toEqual({
      workouts: 0,
      workout_records: 0,
      routines: 0,
      sync_queue: 0,
      id_remaps: 0,
    })
    expect(target.foreignKeysEnabled).toBe(true)
    expect(target.metadata.has('legacy_active_db_import_owner')).toBe(false)

    target.failCopyTable = null
    await migrateDbIfNeeded(target, { ownerId: 'account:alice', legacyOwnerId: null })
    expect(rowCounts(target)).toEqual({
      workouts: 1,
      workout_records: 2,
      routines: 1,
      sync_queue: 1,
      id_remaps: 1,
    })
  })
})

const { SqliteDb } = require('../helpers/sqliteDb')

const owner = { ownerId: 'account:alice', legacyOwnerId: 'account:alice' }

test('upgrading v11 preserves saved RIR in the set details column', async () => {
  const db = new SqliteDb(':memory:')
  try {
    await db.execAsync(`
      CREATE TABLE migration_metadata (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE workouts (id TEXT PRIMARY KEY, created_at DATETIME, is_deleted INTEGER NOT NULL DEFAULT 0);
      CREATE TABLE workout_records (id TEXT PRIMARY KEY, created_at DATETIME, is_deleted INTEGER NOT NULL DEFAULT 0, start_time TEXT, exercise_records TEXT, local_set_rir TEXT);
      CREATE TABLE routines (id TEXT PRIMARY KEY, is_active INTEGER DEFAULT 0, is_deleted INTEGER NOT NULL DEFAULT 0);
      CREATE TABLE sync_queue (sequence INTEGER PRIMARY KEY AUTOINCREMENT, status TEXT DEFAULT 'pending', next_attempt_at INTEGER NOT NULL DEFAULT 0);
      PRAGMA user_version = 11;
    `)
    await db.runAsync(
      'INSERT INTO migration_metadata (key, value) VALUES (?, ?)',
      'legacy_active_db_import_owner',
      owner.ownerId
    )
    const details = JSON.stringify([{ exerciseId: 'squat', reps: [8], weight: [70], rir: [0] }])
    await db.runAsync(
      'INSERT INTO workout_records (id, local_set_rir) VALUES (?, ?)',
      'record',
      details
    )

    await migrateDbIfNeeded(db, owner)

    expect(await db.getFirstAsync('SELECT local_set_details FROM workout_records')).toEqual({
      local_set_details: details,
    })
  } finally {
    await db.closeAsync()
  }
})

test('upgrading a v8 profile creates usable Coach conversation and review tables', async () => {
  const db = new SqliteDb(':memory:')
  try {
    await db.execAsync(`
      CREATE TABLE migration_metadata (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE workouts (id TEXT PRIMARY KEY, created_at DATETIME, is_deleted INTEGER NOT NULL DEFAULT 0);
      CREATE TABLE workout_records (id TEXT PRIMARY KEY, created_at DATETIME, is_deleted INTEGER NOT NULL DEFAULT 0, start_time TEXT, exercise_records TEXT);
      CREATE TABLE routines (id TEXT PRIMARY KEY, is_active INTEGER DEFAULT 0, is_deleted INTEGER NOT NULL DEFAULT 0);
      CREATE TABLE sync_queue (sequence INTEGER PRIMARY KEY AUTOINCREMENT, status TEXT DEFAULT 'pending', next_attempt_at INTEGER NOT NULL DEFAULT 0);
      INSERT INTO workout_records (id, exercise_records) VALUES ('record', '[]');
      PRAGMA user_version = 8;
    `)
    await db.runAsync(
      'INSERT INTO migration_metadata (key, value) VALUES (?, ?)',
      'legacy_active_db_import_owner',
      owner.ownerId
    )

    await migrateDbIfNeeded(db, owner)
    expect(
      await db.getFirstAsync('SELECT exercise_records, local_set_details FROM workout_records')
    ).toEqual({
      exercise_records: '[]',
      local_set_details: null,
    })

    const items = JSON.stringify([{ kind: 'user', text: 'Show my saved workouts' }])
    await db.runAsync(
      'INSERT INTO coach_conversations (id, updated_at, items_json) VALUES (?, ?, ?)',
      'chat',
      '2026-11-23T12:00:00Z',
      items
    )
    expect(
      await db.getFirstAsync('SELECT items_json FROM coach_conversations WHERE id = ?', 'chat')
    ).toEqual({ items_json: items })

    const draft = JSON.stringify({ title: 'Core Focus' })
    const result = JSON.stringify({ workoutIds: ['workout'] })
    await db.runAsync(
      'INSERT INTO coach_draft_saves (revision, draft_json, result_json) VALUES (?, ?, ?)',
      'review',
      draft,
      result
    )
    expect(
      await db.getFirstAsync(
        'SELECT draft_json, result_json FROM coach_draft_saves WHERE revision = ?',
        'review'
      )
    ).toEqual({ draft_json: draft, result_json: result })
  } finally {
    await db.closeAsync()
  }
})

async function seedVersionThree(db, rows = []) {
  await db.execAsync(`
    CREATE TABLE sync_queue (
      id TEXT PRIMARY KEY, endpoint TEXT NOT NULL, method TEXT NOT NULL, payload TEXT,
      local_table TEXT, local_id TEXT, idempotency_key TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP, status TEXT DEFAULT 'pending',
      retry_count INTEGER DEFAULT 0, error_message TEXT
    );
    CREATE TABLE workouts (
      id TEXT PRIMARY KEY, title TEXT NOT NULL, notes TEXT, created_at DATETIME,
      updated_at DATETIME, workout_template TEXT, is_synced INTEGER DEFAULT 0, synced_at DATETIME
    );
    CREATE TABLE workout_records (
      id TEXT PRIMARY KEY, workout_id TEXT NOT NULL, workout_title TEXT NOT NULL,
      notes TEXT, created_at DATETIME, start_time DATETIME, exercise_records TEXT,
      is_synced INTEGER DEFAULT 0, synced_at DATETIME,
      FOREIGN KEY(workout_id) REFERENCES workouts(id) ON UPDATE CASCADE
    );
    CREATE TABLE routines (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT, user_id TEXT,
      routine_type TEXT DEFAULT 'SEQUENTIAL', pattern TEXT, start_date DATETIME,
      created_at DATETIME, updated_at DATETIME, is_active INTEGER DEFAULT 0,
      is_synced INTEGER DEFAULT 0, synced_at DATETIME
    );
    CREATE TABLE id_remaps (table_name TEXT, old_id TEXT, new_id TEXT, PRIMARY KEY(table_name, old_id));
    PRAGMA user_version = 3;
  `)
  for (const [id, key, timestamp] of rows) {
    await db.runAsync(
      'INSERT INTO sync_queue (id, endpoint, method, payload, idempotency_key, created_at, status, retry_count, error_message) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      id,
      'deleteWorkout',
      'API',
      JSON.stringify([id]),
      key,
      timestamp,
      'failed',
      6,
      'offline'
    )
  }
}

async function seedVersionFour(db) {
  await seedVersionThree(db)
  await db.execAsync(`
    CREATE TABLE sync_queue_v4 (
      sequence INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT NOT NULL UNIQUE,
      endpoint TEXT NOT NULL, method TEXT NOT NULL, payload TEXT, local_table TEXT,
      local_id TEXT, idempotency_key TEXT, created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      status TEXT DEFAULT 'pending', retry_count INTEGER DEFAULT 0,
      error_message TEXT, next_attempt_at INTEGER NOT NULL DEFAULT 0
    );
    DROP TABLE sync_queue;
    ALTER TABLE sync_queue_v4 RENAME TO sync_queue;
    PRAGMA user_version = 4;
  `)
}

describe('durable queue schema on real SQLite', () => {
  let target
  let source
  beforeEach(() => {
    target = new SqliteDb(':memory:')
    source = new SqliteDb('')
    mockLegacyDb = source
  })
  afterEach(async () => {
    await Promise.all([target.closeAsync(), source.closeAsync()])
  })

  it('upgrades v3, keeps rows and operation keys, and assigns collision-free order to legacy imports and future inserts', async () => {
    await seedVersionThree(target, [
      ['target-newer', 'kept-key', '2026-02-01'],
      ['target-older', null, '2026-01-01'],
    ])
    await seedVersionThree(source, [
      ['legacy-first', 'legacy-key', '2026-01-01'],
      ['legacy-second', null, '2026-01-01'],
    ])
    await target.runAsync('INSERT INTO id_remaps VALUES (?, ?, ?)', 'workouts', 'local', 'server')
    await migrateDbIfNeeded(target, owner)
    const rows = await target.getAllAsync('SELECT * FROM sync_queue ORDER BY sequence')
    expect(rows.map((row) => row.id)).toEqual([
      'target-older',
      'target-newer',
      'legacy-first',
      'legacy-second',
    ])
    expect(rows.map((row) => row.idempotency_key)).toEqual([
      'target-older',
      'kept-key',
      'legacy-key',
      'legacy-second',
    ])
    expect(rows.every((row) => row.request_payload === null)).toBe(true)
    expect(
      rows.every(
        (row) =>
          row.retry_count === 6 && row.error_message === 'offline' && row.next_attempt_at === 0
      )
    ).toBe(true)
    expect(await target.getAllAsync('SELECT * FROM id_remaps')).toEqual([
      { table_name: 'workouts', old_id: 'local', new_id: 'server' },
    ])
    expect(await target.getFirstAsync('PRAGMA user_version')).toEqual({ user_version: 15 })
    await migrateDbIfNeeded(target, owner)
    expect(await target.getAllAsync('SELECT * FROM sync_queue ORDER BY sequence')).toEqual(rows)
    await target.runAsync('DELETE FROM sync_queue WHERE id = ?', 'legacy-second')
    await target.runAsync(
      'INSERT INTO sync_queue (id, endpoint, method) VALUES (?, ?, ?)',
      'future',
      'deleteWorkout',
      'API'
    )
    expect(
      (await target.getFirstAsync('SELECT sequence FROM sync_queue WHERE id = ?', 'future'))
        .sequence
    ).toBeGreaterThan(rows[3].sequence)
  })

  it('creates a fresh queue with durable sequence and retry deadline defaults', async () => {
    await migrateDbIfNeeded(target, owner)
    await target.runAsync(
      'INSERT INTO sync_queue (id, endpoint, method, idempotency_key) VALUES (?, ?, ?, ?)',
      'new',
      'deleteWorkout',
      'API',
      'new-key'
    )
    expect(
      await target.getFirstAsync(
        'SELECT sequence, next_attempt_at, status, idempotency_key, request_payload FROM sync_queue'
      )
    ).toEqual({
      sequence: 1,
      next_attempt_at: 0,
      status: 'pending',
      idempotency_key: 'new-key',
      request_payload: null,
    })
    expect(await target.getFirstAsync('PRAGMA user_version')).toEqual({ user_version: 15 })
  })

  it('rolls back the queue rebuild and schema version if copying existing rows fails', async () => {
    await seedVersionThree(target, [['existing', 'existing-key', '2026-01-01']])
    const originalExec = target.execAsync.bind(target)
    target.execAsync = async (sql) => {
      if (sql.includes('CREATE TABLE sync_queue_v4')) {
        // Fail after the old table is dropped; both the table and version must return on rollback.
        await originalExec(
          sql.replace(
            'ALTER TABLE sync_queue_v4 RENAME TO sync_queue;',
            'SELECT * FROM forced_failure;'
          )
        )
      } else await originalExec(sql)
    }
    await expect(migrateDbIfNeeded(target, owner)).rejects.toThrow('forced_failure')
    expect(await target.getFirstAsync('PRAGMA user_version')).toEqual({ user_version: 3 })
    expect(
      await target.getFirstAsync('SELECT id, idempotency_key, retry_count FROM sync_queue')
    ).toEqual({ id: 'existing', idempotency_key: 'existing-key', retry_count: 6 })
    expect(
      await target.getFirstAsync("SELECT name FROM sqlite_master WHERE name = 'sync_queue_v4'")
    ).toBeNull()
    target.execAsync = originalExec
    await migrateDbIfNeeded(target, owner)
    expect(await target.getFirstAsync('PRAGMA user_version')).toEqual({ user_version: 15 })
  })
})

describe('local user profile schema on real SQLite', () => {
  let target
  let source
  beforeEach(() => {
    target = new SqliteDb(':memory:')
    source = new SqliteDb('')
    mockLegacyDb = source
  })
  afterEach(async () => {
    await Promise.all([target.closeAsync(), source.closeAsync()])
  })

  it('creates the single-row user profile table and upgrades the schema version', async () => {
    await migrateDbIfNeeded(target, owner)

    expect(await target.getFirstAsync('PRAGMA user_version')).toEqual({ user_version: 15 })
    expect(
      await target.getFirstAsync(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?",
        'user_profile'
      )
    ).toEqual({ name: 'user_profile' })
    expect(
      await target.getFirstAsync(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?",
        'coach_report_drafts'
      )
    ).toEqual({ name: 'coach_report_drafts' })
    expect(await target.getAllAsync('PRAGMA table_info(user_profile)')).toMatchObject([
      { name: 'id', pk: 1 },
      { name: 'user_json', notnull: 1 },
    ])
    await expect(
      target.runAsync('INSERT INTO user_profile (id, user_json) VALUES (2, ?)', '{}')
    ).rejects.toThrow(/CHECK constraint failed/)
  })
})

describe('deletion history schema on real SQLite', () => {
  let target
  let source
  beforeEach(() => {
    target = new SqliteDb(':memory:')
    source = new SqliteDb('')
    mockLegacyDb = source
  })
  afterEach(async () => {
    await Promise.all([target.closeAsync(), source.closeAsync()])
  })

  it('upgrades v4, retains orphan snapshots and queue metadata, and detaches history after deleting a workout', async () => {
    await seedVersionFour(target)
    await target.runAsync('INSERT INTO workouts (id, title) VALUES (?, ?)', 'workout', 'Pull Day')
    await target.runAsync(
      'INSERT INTO workout_records (id, workout_id, workout_title, exercise_records) VALUES (?, ?, ?, ?)',
      'record',
      'workout',
      'Pull Day',
      '[{"exerciseName":"Row","reps":[8]}]'
    )
    await target.execAsync('PRAGMA foreign_keys = OFF')
    await target.runAsync(
      'INSERT INTO workout_records (id, workout_id, workout_title, exercise_records) VALUES (?, ?, ?, ?)',
      'orphan',
      'server-only',
      'Server workout',
      '[{"exerciseName":"Press"}]'
    )
    await target.execAsync('PRAGMA foreign_keys = ON')
    await target.runAsync('INSERT INTO routines (id, name) VALUES (?, ?)', 'routine', 'Weekly')
    await target.runAsync(
      'INSERT INTO sync_queue (id, endpoint, method, payload, idempotency_key, status, retry_count, error_message, next_attempt_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      'delete-job',
      'deleteWorkout',
      'API',
      '["workout"]',
      'stable-key',
      'failed',
      3,
      'offline',
      12345
    )
    await migrateDbIfNeeded(target, owner)

    expect(await target.getFirstAsync('PRAGMA user_version')).toEqual({ user_version: 15 })
    expect(await target.getFirstAsync('PRAGMA foreign_keys')).toEqual({ foreign_keys: 1 })
    expect(await target.getAllAsync('PRAGMA foreign_key_check')).toEqual([])
    expect(
      await target.getFirstAsync('SELECT * FROM sync_queue WHERE id = ?', 'delete-job')
    ).toMatchObject({
      sequence: 1,
      payload: '["workout"]',
      idempotency_key: 'stable-key',
      status: 'failed',
      retry_count: 3,
      error_message: 'offline',
      next_attempt_at: 12345,
      request_payload: null,
      error_code: null,
    })
    expect(
      await target.getFirstAsync('SELECT server_version FROM workouts WHERE id = ?', 'workout')
    ).toEqual({ server_version: null })
    expect(
      await target.getFirstAsync('SELECT server_version FROM routines WHERE id = ?', 'routine')
    ).toEqual({ server_version: null })
    expect(
      await target.getFirstAsync('SELECT is_deleted FROM routines WHERE id = ?', 'routine')
    ).toEqual({ is_deleted: 0 })
    expect(
      await target.getFirstAsync('SELECT is_deleted FROM workout_records WHERE id = ?', 'record')
    ).toEqual({ is_deleted: 0 })

    await target.runAsync('DELETE FROM workouts WHERE id = ?', 'workout')
    expect(
      await target.getFirstAsync(
        'SELECT workout_id, workout_title, exercise_records FROM workout_records WHERE id = ?',
        'record'
      )
    ).toEqual({
      workout_id: null,
      workout_title: 'Pull Day',
      exercise_records: '[{"exerciseName":"Row","reps":[8]}]',
    })
    expect(
      await target.getFirstAsync(
        'SELECT workout_id, workout_title FROM workout_records WHERE id = ?',
        'orphan'
      )
    ).toEqual({
      workout_id: null,
      workout_title: 'Server workout',
    })
  })

  it('creates the v5 schema fresh and rolls a failed v4 rebuild back without losing data', async () => {
    await seedVersionFour(target)
    await target.runAsync('INSERT INTO workouts (id, title) VALUES (?, ?)', 'kept', 'Kept')
    const originalExec = target.execAsync.bind(target)
    target.execAsync = async (sql) => {
      if (sql.includes('CREATE TABLE workout_records_v5')) {
        await originalExec(
          sql.replace(
            'ALTER TABLE workout_records_v5 RENAME TO workout_records;',
            'SELECT * FROM forced_failure;'
          )
        )
      } else await originalExec(sql)
    }
    await expect(migrateDbIfNeeded(target, owner)).rejects.toThrow('forced_failure')
    expect(await target.getFirstAsync('PRAGMA user_version')).toEqual({ user_version: 4 })
    expect(
      await target.getFirstAsync('SELECT id, title FROM workouts WHERE id = ?', 'kept')
    ).toEqual({ id: 'kept', title: 'Kept' })
    expect(
      await target.getFirstAsync("SELECT name FROM sqlite_master WHERE name = 'workout_records_v5'")
    ).toBeNull()
    expect(await target.getFirstAsync('PRAGMA foreign_keys')).toEqual({ foreign_keys: 1 })
    target.execAsync = originalExec
    await migrateDbIfNeeded(target, owner)
    expect(await target.getFirstAsync('PRAGMA user_version')).toEqual({ user_version: 15 })

    const fresh = new SqliteDb(':memory:')
    mockLegacyDb = new SqliteDb('')
    await migrateDbIfNeeded(fresh, owner)
    expect(await fresh.getFirstAsync('PRAGMA user_version')).toEqual({ user_version: 15 })
    const indexes = await fresh.getAllAsync(
      "SELECT name FROM sqlite_master WHERE type = 'index' AND name LIKE 'idx_%' ORDER BY name"
    )
    expect(indexes.map((row) => row.name)).toEqual([
      'idx_routines_active',
      'idx_sync_queue_pending',
      'idx_workout_records_active_created',
      'idx_workouts_active_created',
    ])
    expect(await fresh.getAllAsync('PRAGMA foreign_key_list(workout_records)')).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ on_delete: 'SET NULL', on_update: 'CASCADE' }),
      ])
    )
    await fresh.closeAsync()
  })
})
