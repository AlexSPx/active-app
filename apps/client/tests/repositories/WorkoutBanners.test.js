jest.mock('../../lib/sync', () => ({
  syncEngine: {
    enqueue: jest.fn(),
    scheduleQueueProcessing: jest.fn(),
    withIdRemapLock: (op) => op(),
    resolveId: (_, id) => id,
  },
}))
const { DatabaseSync } = require('node:sqlite')
const { syncEngine } = require('../../lib/sync')
const { WorkoutRepository } = require('../../lib/repositories/WorkoutRepository')

test('real SQLite: banner changes survive reopen and server refresh but do not leak into remote requests', async () => {
  const sql = new DatabaseSync(':memory:')
  sql.exec(
    'CREATE TABLE workouts (id TEXT PRIMARY KEY,title,notes,created_at,updated_at,workout_template,is_deleted DEFAULT 0,is_synced,synced_at,server_version)'
  )
  const db = {
    getFirstAsync: async (query, ...values) => sql.prepare(query).get(...values),
    runAsync: async (query, ...values) => sql.prepare(query).run(...values),
    withTransactionAsync: async (fn) => {
      sql.exec('BEGIN')
      try {
        await fn()
        sql.exec('COMMIT')
      } catch (e) {
        sql.exec('ROLLBACK')
        throw e
      }
    },
  }
  const { template, selected } = {
    template: { exercises: [{ exerciseId: 'press', weight: [60], reps: [8] }] },
    selected: [{ id: 'press', category: 'STRENGTH', name: 'Bench press' }],
  }
  const request = { title: 'Push', template }
  const repo = new WorkoutRepository(db)
  const { id, workoutTemplate } = await repo.create(request, selected, 'kettlebell')
  const reopen = () => new WorkoutRepository(db).getById(id)
  expect((await reopen()).workoutTemplate.bannerId).toBe('kettlebell')
  expect(syncEngine.enqueue.mock.calls[0][0].payload.template).toEqual({
    exercises: template.exercises,
  })
  const canonical = {
    id,
    title: 'Renamed remotely',
    createdAt: '2026',
    updatedAt: '2026',
    version: 7,
    workoutTemplate: {
      ...workoutTemplate,
      bannerId: undefined,
      id: 'remote-template',
      coachSchedule: { preparation: [], estimatedSeconds: 30, transitionSeconds: 10 },
    },
  }
  await repo.hydrateWorkouts([canonical])
  expect(await reopen()).toMatchObject({
    title: canonical.title,
    workoutTemplate: { id: 'remote-template', bannerId: 'kettlebell' },
  })
  await repo.update(id, {}, selected, 'none')
  expect((await reopen()).workoutTemplate).toEqual({
    ...canonical.workoutTemplate,
    bannerId: 'none',
  })
  expect(sql.prepare('SELECT is_synced,server_version FROM workouts').get()).toEqual({
    is_synced: 1,
    server_version: 7,
  })
  expect(syncEngine.enqueue).toHaveBeenCalledTimes(1)
  await repo.update(id, { title: 'Pushing' }, selected, 'plates')
  expect((await reopen()).workoutTemplate).toEqual({
    ...canonical.workoutTemplate,
    bannerId: 'plates',
  })
  expect(syncEngine.enqueue.mock.calls[1][0].payload).toEqual([
    id,
    { title: 'Pushing', baseVersion: 7 },
  ])
  await repo.update(id, { template }, selected)
  expect((await reopen()).workoutTemplate.bannerId).toBe('plates')
  expect(syncEngine.enqueue.mock.calls[2][0].payload).toEqual([id, { template, baseVersion: 7 }])
  sql.close()
})
