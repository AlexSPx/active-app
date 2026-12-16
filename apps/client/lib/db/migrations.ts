/**
 * Per-owner SQLite schema setup and one-time import from the legacy database.
 * Called during SQLiteProvider's onInit callback.
 */
import * as SQLite from 'expo-sqlite'
import type { SQLiteBindValue, SQLiteDatabase } from 'expo-sqlite'
import type { User } from '../../types/api'
import { getProfileScope, isCurrentProfile, type ProfileScope } from '../profileScope'
import { historyMigration } from './historyIndex'

const DATABASE_VERSION = 15
const LEGACY_DATABASE_NAME = 'active.db'
const LEGACY_OWNER_KEY = 'legacy_active_db_owner'
const LEGACY_IMPORT_KEY = 'legacy_active_db_import_owner'
const UNKNOWN_OWNER = 'unknown'
const LEGACY_TABLES = ['workouts', 'workout_records', 'routines', 'sync_queue', 'id_remaps']

export interface DatabaseOwnerInfo {
  ownerId: string
  /** The owner cached before auth/profile refresh for this app startup. */
  legacyOwnerId: string | null
}

export async function migrateDbIfNeeded(db: SQLiteDatabase, owner: DatabaseOwnerInfo) {
  await migrateSchema(db)
  await ensureMetadataTable(db)

  const completedOwner = await getMetadata(db, LEGACY_IMPORT_KEY)
  if (completedOwner) {
    if (completedOwner !== owner.ownerId) {
      throw new Error(`Database import belongs to ${completedOwner}, not ${owner.ownerId}`)
    }
    return
  }

  const legacyDb = await SQLite.openDatabaseAsync(LEGACY_DATABASE_NAME)
  try {
    await migrateSchema(legacyDb)
    await ensureMetadataTable(legacyDb)

    let legacyOwnerId = await getMetadata(legacyDb, LEGACY_OWNER_KEY)
    if (!legacyOwnerId && (await hasLegacyRows(legacyDb))) {
      // This source-side claim is committed before copying, so a later account cannot claim it.
      await legacyDb.withTransactionAsync(async () => {
        await legacyDb.runAsync(
          'INSERT OR IGNORE INTO migration_metadata (key, value) VALUES (?, ?)',
          LEGACY_OWNER_KEY,
          owner.legacyOwnerId ?? UNKNOWN_OWNER
        )
      })
      legacyOwnerId = await getMetadata(legacyDb, LEGACY_OWNER_KEY)
    }

    if (!legacyOwnerId || legacyOwnerId === UNKNOWN_OWNER || legacyOwnerId !== owner.ownerId) {
      await db.runAsync(
        'INSERT OR IGNORE INTO migration_metadata (key, value) VALUES (?, ?)',
        LEGACY_IMPORT_KEY,
        owner.ownerId
      )
      return
    }
    if (db.databasePath === legacyDb.databasePath) {
      throw new Error('Cannot import the legacy database into itself')
    }

    const rowsByTable = await getLegacyRows(legacyDb)
    const copy = async (transaction: SQLiteDatabase) => {
      const importedOwner = await getMetadata(transaction, LEGACY_IMPORT_KEY)
      if (importedOwner) {
        if (importedOwner !== owner.ownerId) {
          throw new Error(`Database import belongs to ${importedOwner}, not ${owner.ownerId}`)
        }
        return
      }

      for (const table of LEGACY_TABLES) {
        for (const row of rowsByTable[table]) {
          // The destination allocates its own sequence after existing queued work.
          const columns = Object.keys(row).filter(
            (column) => table !== 'sync_queue' || column !== 'sequence'
          )
          const names = columns.map((column) => `"${column.replace(/"/g, '""')}"`).join(', ')
          const placeholders = columns.map(() => '?').join(', ')
          await transaction.runAsync(
            `INSERT OR IGNORE INTO ${table} (${names}) VALUES (${placeholders})`,
            columns.map((column) => row[column])
          )
        }
      }
      await transaction.runAsync(
        'INSERT INTO migration_metadata (key, value) VALUES (?, ?)',
        LEGACY_IMPORT_KEY,
        owner.ownerId
      )
    }

    // Legacy records can reference server workouts absent from the local workouts table.
    // onInit runs before consumers render, so this connection-local PRAGMA and transaction are serialized.
    await db.execAsync('PRAGMA foreign_keys = OFF')
    try {
      await db.withTransactionAsync(() => copy(db))
    } finally {
      await db.execAsync('PRAGMA foreign_keys = ON')
    }
  } finally {
    await legacyDb.closeAsync()
  }
}

async function migrateSchema(db: SQLiteDatabase) {
  // Enable WAL for better performance
  await db.execAsync('PRAGMA journal_mode = "wal";')
  // Enable foreign keys
  await db.execAsync('PRAGMA foreign_keys = ON;')

  const result = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version')
  const currentDbVersion = result?.user_version ?? 0

  if (currentDbVersion >= DATABASE_VERSION) return

  console.log(`Migrating database from version ${currentDbVersion} to ${DATABASE_VERSION}`)

  // Rebuilding workout_records must retain legacy rows whose workout is absent locally.
  await db.execAsync('PRAGMA foreign_keys = OFF')
  try {
    await db.withTransactionAsync(async () => {
      if (currentDbVersion === 0) {
        await db.execAsync(`
      -- Sync Queue for Store & Forward
      CREATE TABLE IF NOT EXISTS sync_queue (
        id TEXT PRIMARY KEY,
        endpoint TEXT NOT NULL,
        method TEXT NOT NULL,
        payload TEXT,
        local_table TEXT,
        local_id TEXT,
        idempotency_key TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        status TEXT DEFAULT 'pending',
        retry_count INTEGER DEFAULT 0,
        error_message TEXT
      );

      CREATE TABLE IF NOT EXISTS workouts (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        notes TEXT,
        created_at DATETIME,
        updated_at DATETIME,
        workout_template TEXT,
        is_synced INTEGER DEFAULT 0,
        synced_at DATETIME
      );

      CREATE TABLE IF NOT EXISTS workout_records (
        id TEXT PRIMARY KEY,
        workout_id TEXT NOT NULL,
        workout_title TEXT NOT NULL,
        notes TEXT,
        created_at DATETIME,
        start_time DATETIME,
        exercise_records TEXT,
        is_synced INTEGER DEFAULT 0,
        synced_at DATETIME,
        FOREIGN KEY(workout_id) REFERENCES workouts(id) ON UPDATE CASCADE
      );

      CREATE TABLE IF NOT EXISTS routines (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT,
        user_id TEXT,
        routine_type TEXT DEFAULT 'SEQUENTIAL',
        pattern TEXT,
        start_date DATETIME,
        created_at DATETIME,
        updated_at DATETIME,
        is_active INTEGER DEFAULT 0,
        is_synced INTEGER DEFAULT 0,
        synced_at DATETIME
      );
    `)

        await db.execAsync('PRAGMA user_version = 1')
      }

      if (currentDbVersion < 2) {
        const columns = await db.getAllAsync<{ name: string }>('PRAGMA table_info(sync_queue)')
        if (!columns.some((column) => column.name === 'idempotency_key')) {
          await db.execAsync('ALTER TABLE sync_queue ADD COLUMN idempotency_key TEXT;')
        }

        await db.execAsync('PRAGMA user_version = 2')
      }

      if (currentDbVersion < 3) {
        await db.execAsync(`
      CREATE TABLE IF NOT EXISTS id_remaps (
        table_name TEXT NOT NULL,
        old_id TEXT NOT NULL,
        new_id TEXT NOT NULL,
        PRIMARY KEY (table_name, old_id)
      );
      PRAGMA user_version = 3;
    `)
      }

      if (currentDbVersion < 4) {
        await db.execAsync(`
      CREATE TABLE sync_queue_v4 (
        sequence INTEGER PRIMARY KEY AUTOINCREMENT,
        id TEXT NOT NULL UNIQUE,
        endpoint TEXT NOT NULL,
        method TEXT NOT NULL,
        payload TEXT,
        local_table TEXT,
        local_id TEXT,
        idempotency_key TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        status TEXT DEFAULT 'pending',
        retry_count INTEGER DEFAULT 0,
        error_message TEXT,
        next_attempt_at INTEGER NOT NULL DEFAULT 0
      );
      INSERT INTO sync_queue_v4 (
        id, endpoint, method, payload, local_table, local_id, idempotency_key,
        created_at, status, retry_count, error_message
      )
      SELECT id, endpoint, method, payload, local_table, local_id,
        COALESCE(idempotency_key, id), created_at, status, retry_count, error_message
      FROM sync_queue ORDER BY created_at ASC, rowid ASC;
      DROP TABLE sync_queue;
      ALTER TABLE sync_queue_v4 RENAME TO sync_queue;
      PRAGMA user_version = 4;
    `)
      }

      if (currentDbVersion < 5) {
        await db.execAsync(`
      ALTER TABLE workouts ADD COLUMN is_deleted INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE routines ADD COLUMN is_deleted INTEGER NOT NULL DEFAULT 0;
      CREATE TABLE workout_records_v5 (
        id TEXT PRIMARY KEY,
        workout_id TEXT,
        workout_title TEXT NOT NULL,
        notes TEXT,
        created_at DATETIME,
        start_time DATETIME,
        exercise_records TEXT,
        is_synced INTEGER DEFAULT 0,
        synced_at DATETIME,
        is_deleted INTEGER NOT NULL DEFAULT 0,
        FOREIGN KEY(workout_id) REFERENCES workouts(id) ON DELETE SET NULL ON UPDATE CASCADE
      );
      INSERT INTO workout_records_v5 (
        id, workout_id, workout_title, notes, created_at, start_time, exercise_records,
        is_synced, synced_at
      ) SELECT id,
        CASE WHEN workout_id IN (SELECT id FROM workouts) THEN workout_id ELSE NULL END,
        workout_title, notes, created_at, start_time, exercise_records, is_synced, synced_at
      FROM workout_records;
      DROP TABLE workout_records;
      ALTER TABLE workout_records_v5 RENAME TO workout_records;
      PRAGMA user_version = 5;
      `)
      }

      if (currentDbVersion < 6) {
        // shortcut: older processing attempts have no server receipt; reconcile uncertain jobs before client rollout.
        await db.execAsync(`
      ALTER TABLE sync_queue ADD COLUMN request_payload TEXT;
      PRAGMA user_version = 6;
      `)
      }

      if (currentDbVersion < 7) {
        await db.execAsync(`
      ALTER TABLE workouts ADD COLUMN server_version INTEGER;
      ALTER TABLE routines ADD COLUMN server_version INTEGER;
      ALTER TABLE sync_queue ADD COLUMN error_code TEXT;
      PRAGMA user_version = 7;
      `)
      }

      if (currentDbVersion < 8) {
        await db.execAsync(`
      CREATE TABLE IF NOT EXISTS user_profile (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        user_json TEXT NOT NULL
      );
      PRAGMA user_version = 8;
      `)
      }

      if (currentDbVersion < 9) {
        await db.execAsync(`
      CREATE TABLE IF NOT EXISTS coach_draft_saves (
        revision TEXT PRIMARY KEY,
        draft_json TEXT NOT NULL,
        result_json TEXT NOT NULL
      );
      PRAGMA user_version = 9;
      `)
      }
      if (currentDbVersion < 10) {
        await db.execAsync(`
      CREATE TABLE IF NOT EXISTS coach_conversations (
        id TEXT PRIMARY KEY,
        updated_at TEXT NOT NULL,
        items_json TEXT NOT NULL
      );
      PRAGMA user_version = 10;
      `)
      }

      if (currentDbVersion < 11) {
        await db.execAsync(`
      ALTER TABLE workout_records ADD COLUMN local_set_rir TEXT;
      PRAGMA user_version = 11;
      `)
      }

      if (currentDbVersion < 12) {
        await db.execAsync(`
      ALTER TABLE workout_records RENAME COLUMN local_set_rir TO local_set_details;
      PRAGMA user_version = 12;
      `)
      }

      if (currentDbVersion < 13) {
        await db.execAsync(`
      CREATE INDEX IF NOT EXISTS idx_workouts_active_created ON workouts (is_deleted, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_workout_records_active_created ON workout_records (is_deleted, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_routines_active ON routines (is_deleted, is_active);
      CREATE INDEX IF NOT EXISTS idx_sync_queue_pending ON sync_queue (status, next_attempt_at, sequence);
      PRAGMA user_version = 13;
      `)
      }
      if (currentDbVersion < 14) await db.execAsync(historyMigration)
      if (currentDbVersion < 15) {
        await db.execAsync(`
      CREATE TABLE IF NOT EXISTS coach_report_drafts (
        id TEXT PRIMARY KEY,
        created_at TEXT NOT NULL,
        payload_json TEXT NOT NULL
      );
      PRAGMA user_version = 15;
      `)
      }
    })
  } finally {
    await db.execAsync('PRAGMA foreign_keys = ON')
  }
}

/**
 * Seeds the current owner database with its local profile without replacing a
 * profile already saved by an earlier launch.
 */
export async function initializeLocalUser(db: SQLiteDatabase, seed: User): Promise<void> {
  const scope = getProfileScope()
  assertCurrentProfile(scope)

  await db.withTransactionAsync(async () => {
    assertCurrentProfile(scope)
    await db.runAsync(
      'INSERT OR IGNORE INTO user_profile (id, user_json) VALUES (1, ?)',
      JSON.stringify(seed)
    )
    assertCurrentProfile(scope)
  })

  assertCurrentProfile(scope)
}

function assertCurrentProfile(scope: ProfileScope): void {
  if (!isCurrentProfile(scope)) throw new Error('Profile changed during user initialization')
}

async function ensureMetadataTable(db: SQLiteDatabase) {
  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS migration_metadata (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `)
}

async function getMetadata(db: SQLiteDatabase, key: string) {
  const row = await db.getFirstAsync<{ value: string }>(
    'SELECT value FROM migration_metadata WHERE key = ?',
    key
  )
  return row?.value ?? null
}

async function hasLegacyRows(db: SQLiteDatabase) {
  for (const table of LEGACY_TABLES) {
    const row = await db.getFirstAsync<{ count: number }>(`SELECT COUNT(*) AS count FROM ${table}`)
    if ((row?.count ?? 0) > 0) return true
  }
  return false
}

async function getLegacyRows(db: SQLiteDatabase) {
  const rowsByTable: Record<string, Record<string, SQLiteBindValue>[]> = {}
  for (const table of LEGACY_TABLES) {
    rowsByTable[table] = await db.getAllAsync<Record<string, SQLiteBindValue>>(
      `SELECT * FROM ${table}${table === 'sync_queue' ? ' ORDER BY sequence ASC' : ''}`
    )
  }
  return rowsByTable
}
