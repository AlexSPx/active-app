/**
 * BaseRepository - Abstract base class for all entity repositories.
 *
 * Provides:
 *  - Shared SQLite DB handle
 *  - SyncEngine integration
 *  - Collision-safe local ID generation
 *  - Helper methods for common DB operations
 */
import { type SQLiteDatabase } from 'expo-sqlite'
import { syncEngine, type SyncJobConfig } from '../sync'

export function nextUpdatedAt(previous?: string | null): string {
  const previousTime = Date.parse(previous ?? '')
  const minimum = Number.isFinite(previousTime) ? previousTime + 1 : 0
  return new Date(Math.max(Date.now(), minimum)).toISOString()
}

export abstract class BaseRepository {
  constructor(protected db: SQLiteDatabase) {}

  /**
   * Generate a collision-safe temporary local ID.
   * Uses timestamp + random suffix to avoid collisions across offline sessions.
   */
  protected generateLocalId(): string {
    return `local_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 10)}`
  }

  protected async enqueueSync(config: SyncJobConfig): Promise<void> {
    await syncEngine.enqueue(config, this.db)
  }

  protected async commitMutation<T>(
    mutation: (transaction: SQLiteDatabase) => Promise<{ value: T; job: SyncJobConfig | null }>
  ): Promise<T> {
    return syncEngine.withIdRemapLock(async () => {
      let value!: T
      // Keep the configured connection; foreign_keys is per-connection and the exclusive helper opens a new one.
      await this.db.withTransactionAsync(async () => {
        const result = await mutation(this.db)
        value = result.value
        if (result.job) await syncEngine.enqueue(result.job, this.db, { processAfterInsert: false })
      })

      syncEngine.scheduleQueueProcessing()
      return value
    })
  }

  /**
   * Run a SELECT query and return all matching rows.
   */
  protected async queryAll<T>(sql: string, ...params: any[]): Promise<T[]> {
    return this.db.getAllAsync<T>(sql, ...params)
  }

  /**
   * Run a SELECT query and return the first matching row (or null).
   */
  protected async queryFirst<T>(sql: string, ...params: any[]): Promise<T | null> {
    return this.db.getFirstAsync<T>(sql, ...params)
  }

  /**
   * Run an INSERT / UPDATE / DELETE statement.
   */
  protected async run(sql: string, ...params: any[]): Promise<void> {
    await this.db.runAsync(sql, ...params)
  }
}
