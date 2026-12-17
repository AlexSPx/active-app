jest.mock('../../features/launch/launchFacade', () => ({
  launchFacade: {
    sync: { queueMode: () => 'local-only' },
    api: { backendMode: () => 'device' },
  },
}))
const { DatabaseSync } = require('node:sqlite')
const {
  correctDeviceSet,
  reverseCorrection,
  correctedRows,
} = require('../../features/history/correction')
const { getProfileScope } = require('../../lib/profileScope')
const rows = [
  { exerciseId: 'press', occurrence: 0, reps: [7], weight: [40] },
  {
    exerciseId: 'press',
    occurrence: 1,
    reps: [10, 8],
    weight: [20, 60],
    warmupSetIndices: [0],
    rir: [null, 2],
    stagedSets: [{ setIndex: 1, technique: 'drop-set', efforts: [{ reps: 3, weight: 30 }] }],
  },
]
const change = {
  recordId: 'w',
  exerciseId: 'press',
  exerciseIndex: 1,
  setIndex: 1,
  before: { weight: 60, reps: 8 },
  after: { weight: 62.5, reps: 9 },
}
const json = JSON.stringify(rows)
function setup() {
  const sql = new DatabaseSync(':memory:')
  sql.exec(`CREATE TABLE workout_records(id TEXT PRIMARY KEY, exercise_records TEXT, local_set_details TEXT,
    is_synced INTEGER DEFAULT 0, synced_at TEXT, is_deleted INTEGER DEFAULT 0);
    CREATE TABLE sync_queue(local_id TEXT, local_table TEXT);`)
  sql
    .prepare("INSERT INTO workout_records(id, exercise_records, local_set_details) VALUES('w',?,?)")
    .run(json, json)
  const db = {
    getFirstAsync: async (query, ...values) => sql.prepare(query).get(...values),
    runAsync: async (query, ...values) => sql.prepare(query).run(...values),
    withExclusiveTransactionAsync: async (f) => {
      sql.exec('BEGIN')
      try {
        await f(db)
        sql.exec('COMMIT')
      } catch (e) {
        sql.exec('ROLLBACK')
        throw e
      }
    },
  }
  return { db, sql }
}
test('device edit targets one occurrence, preserves drop and RIR, rejects stale saves and undoes both copies', async () => {
  const { db, sql } = setup()
  const scope = getProfileScope()
  try {
    await correctDeviceSet(db, scope, change)
    const result = await db.getFirstAsync('SELECT * FROM workout_records')
    expect(result.local_set_details).toEqual(result.exercise_records)
    expect(JSON.parse(result.exercise_records)).toEqual([
      rows[0],
      { ...rows[1], weight: [20, 62.5], reps: [10, 9] },
    ])
    await expect(correctDeviceSet(db, scope, change)).rejects.toThrow()
    await correctDeviceSet(db, scope, reverseCorrection(change))
    expect(await db.getFirstAsync('SELECT * FROM workout_records')).toMatchObject({
      local_set_details: json,
      exercise_records: json,
    })
    await db.runAsync("INSERT INTO sync_queue VALUES('w','workout_records')")
    await expect(correctDeviceSet(db, scope, change)).rejects.toThrow()
    expect(await db.getFirstAsync('SELECT * FROM workout_records')).toMatchObject({
      local_set_details: json,
      exercise_records: json,
    })
  } finally {
    sql.close()
  }
})
test('rejects invalid loads and imported achievements', () => {
  expect(() => correctedRows(json, { ...change, after: { weight: -2, reps: 9 } })).toThrow()
  expect(() =>
    correctedRows(JSON.stringify([rows[0], { ...rows[1], achievedOneRmValue: 73 }]), change)
  ).toThrow()
})
