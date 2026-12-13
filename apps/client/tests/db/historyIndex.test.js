const { performance } = require('node:perf_hooks')
jest.mock('../../lib/sync', () => ({}))
jest.mock('../../lib/hooks/useRepository', () => ({}))
jest.mock('../../lib/hooks/useProfileQueryKeys', () => ({}))
jest.mock('../../features/launch/launchFacade', () => ({}))
const { DatabaseSync } = require('node:sqlite')
const { historyMigration, historySql, progressionSql } = require('../../lib/db/historyIndex')
const { CoachHistoryRepository } = require('../../lib/repositories/CoachHistoryRepository')
const { WorkoutRepository } = require('../../lib/repositories/WorkoutRepository')
const { localProgression } = require('../../features/exercises/hooks/useExerciseProgression')

const interval = { start: '2026-01-01T00:00:00Z', end: '2026-01-31T00:00:00Z' }
const exercise = {
  kind: 'custom',
  match: (e) => (e.name === 'Press' ? 'match' : null),
  suggest: () => true,
}
const entry = (exerciseId) => ({
  exerciseId,
  exerciseName: 'Press',
  reps: [5, 6],
  weight: [40, 45],
})
function fixture() {
  const sql = new DatabaseSync(':memory:')
  sql.exec(`CREATE TABLE workout_records(id TEXT PRIMARY KEY, created_at DATETIME, start_time DATETIME, exercise_records TEXT, is_deleted INTEGER DEFAULT 0);
 CREATE INDEX idx_workout_records_active_created ON workout_records(is_deleted,created_at DESC)`)
  const insert = sql.prepare('INSERT INTO workout_records VALUES(?,?,?,?,0)')
  const db = { getAllAsync: async (q, ...p) => sql.prepare(q).all(...p) }
  const scan = new CoachHistoryRepository({
    getAllAsync: () =>
      db.getAllAsync(
        'SELECT id,start_time,created_at,exercise_records FROM workout_records WHERE is_deleted=0 ORDER BY id'
      ),
  })
  const indexed = new CoachHistoryRepository(db)
  const workouts = new WorkoutRepository(db)
  return {
    sql,
    insert,
    workouts,
    coach: (fast, filter = exercise) =>
      (fast ? indexed : scan).readHistory({ interval, exercise: filter }),
    widget: async (fast) =>
      localProgression(
        await (fast ? workouts.getProgressionRecords('x') : workouts.getAllRecords()),
        'x',
        'Press'
      ),
  }
}

test('backfill, edits, tombstones and replacement preserve history semantics', async () => {
  const { sql, insert, workouts, coach, widget } = fixture()
  try {
    const payload = JSON.stringify([entry('x')])
    insert.run('start', interval.end, '2026-01-01T02:00:00.000+02:00', payload)
    insert.run('before', interval.start, '2025-12-31T23:59:59.999Z', payload)
    insert.run(
      'last',
      interval.start,
      '2026-01-30T18:59:59.999-05:00',
      JSON.stringify([entry('y')])
    )
    insert.run('end', interval.end, null, payload)
    insert.run('broken', interval.start, null, '{')
    insert.run('invalid', '2024-01-01', interval.end, payload)
    insert.run('legacy', interval.start, '', JSON.stringify([entry(null)]))
    insert.run('precision', interval.start, '2026-01-30T23:59:59.9999Z', payload)
    sql.exec(historyMigration)
    const all = await coach(true, null)
    expect(all).toEqual(await coach(false, null))
    expect(all.records.map((r) => r.id)).toEqual(['last', 'legacy', 'precision', 'start'])
    expect(all.limitations[1]).toMatch(/^2 local/)
    expect(await coach(true)).toEqual(await coach(false))
    expect((await coach(true)).kind).toBe('ambiguous')
    expect(await widget(true)).toEqual(await widget(false))
    const ids = async () => (await workouts.getProgressionRecords('x')).map((r) => r.id)
    expect(await ids()).not.toContain('last')
    sql
      .prepare("UPDATE workout_records SET exercise_records=?,start_time=? WHERE id='last'")
      .run(payload, interval.end)
    expect(await ids()).toContain('last')
    expect(await coach(true)).toEqual(await coach(false))
    sql.exec("UPDATE workout_records SET is_deleted=1 WHERE id='last'")
    expect(await ids()).not.toContain('last')
    sql.exec('DELETE FROM workout_records')
    expect(sql.prepare('SELECT count(*) n FROM history_exercises').get().n).toBe(0)
    insert.run('restored', interval.start, null, payload)
    expect(await ids()).toEqual(['restored'])
    expect(await coach(true)).toEqual(await coach(false))
  } finally {
    sql.close()
  }
})

async function median(fn) {
  const samples = []
  for (let i = 0; i < 11; i++) {
    const start = performance.now()
    await fn()
    samples.push(performance.now() - start)
  }
  return samples.sort((a, b) => a - b)[5].toFixed(2)
}
;(process.env.PROFILE_HISTORY ? test : test.skip)(
  'profile history',
  async () => {
    for (const size of [100, 1000, 5000]) {
      const { sql, insert, coach, widget } = fixture()
      try {
        for (let i = 0; i < size; i++) {
          const date = new Date(Date.parse(interval.end) - (i + 1) * 86400000).toISOString()
          insert.run(
            String(i),
            date,
            null,
            JSON.stringify([entry(i % 10 ? 'y' : 'x'), entry('a'), entry('b')])
          )
        }
        const t = performance.now()
        sql.exec(historyMigration)
        console.log(size, 'backfill ms', performance.now() - t)
        for (const [q, p] of [
          [historySql, [Date.parse(interval.start), Date.parse(interval.end)]],
          [progressionSql, ['x']],
        ]) {
          console.log(
            sql
              .prepare('EXPLAIN QUERY PLAN ' + q)
              .all(...p)
              .map((r) => r.detail)
          )
        }
        for (const [label, fn] of [
          ['coach', (fast) => coach(fast, null)],
          ['widget', widget],
        ]) {
          expect(await fn(true)).toEqual(await fn(false))
          console.log(size, label, await median(() => fn(false)), await median(() => fn(true)))
        }
      } finally {
        sql.close()
      }
    }
  },
  30000
)
