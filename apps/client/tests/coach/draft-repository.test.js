jest.mock('../../features/launch/launchFacade', () => ({
  launchFacade: {
    api: { backendMode: jest.fn(() => 'device') },
    sync: { queueMode: jest.fn(() => 'local-only') },
  },
}))
jest.mock('../../lib/sync', () => {
  let tail = Promise.resolve()
  return {
    syncEngine: {
      withIdRemapLock: (fn) => {
        const result = tail.then(fn)
        tail = result.catch(() => {})
        return result
      },
    },
  }
})
const { DatabaseSync } = require('node:sqlite')
const { CoachDraftRepository } = require('../../lib/repositories/CoachDraftRepository')
const { getProfileScope, setActiveProfileOwner } = require('../../lib/profileScope')

function createDb() {
  const sql = new DatabaseSync(':memory:')
  sql.exec(`CREATE TABLE workouts (id TEXT PRIMARY KEY, title TEXT, notes TEXT, created_at TEXT, updated_at TEXT, workout_template TEXT, is_synced INTEGER);
    CREATE TABLE routines (id TEXT PRIMARY KEY, name TEXT, description TEXT, routine_type TEXT, pattern TEXT, start_date TEXT, created_at TEXT, updated_at TEXT, is_active INTEGER, is_synced INTEGER);
    CREATE TABLE coach_draft_saves (revision TEXT PRIMARY KEY, draft_json TEXT NOT NULL, result_json TEXT NOT NULL);`)
  return {
    sql,
    failOnWorkout: 0,
    inserted: 0,
    async getFirstAsync(query, ...params) {
      return sql.prepare(query).get(...params) ?? null
    },
    async runAsync(query, ...params) {
      const result = sql.prepare(query).run(...params)
      if (query.includes('INSERT INTO workouts') && ++this.inserted === this.failOnWorkout)
        throw new Error('injected failure')
      return result
    },
    async withTransactionAsync(fn) {
      sql.exec('BEGIN')
      try {
        await fn()
        sql.exec('COMMIT')
      } catch (error) {
        sql.exec('ROLLBACK')
        throw error
      }
    },
  }
}
const request = 'Create 1 chest exercise using bodyweight'
const exercise = { id: 'local:exercise:Pushups', name: 'Pushups' }
const draft = {
  version: 1,
  kind: 'routine_draft',
  assumptions: [],
  workouts: ['a', 'b', 'c'].map((ref, i) => ({
    ref,
    title: `Day ${i + 1}`,
    exercises: [
      {
        catalogId: exercise.id,
        sets:
          i === 1
            ? [{ kind: 'timed', durationSeconds: 30 }]
            : [{ kind: 'strength', repetitions: 8, load: { kind: 'bodyweight' } }],
        guidance: { restSeconds: 90, progression: 'Progress gradually' },
      },
    ],
  })),
  routine: {
    type: 'SEQUENTIAL',
    title: 'Three days',
    days: [
      { kind: 'workout', workoutRef: 'a' },
      { kind: 'rest' },
      { kind: 'workout', workoutRef: 'b' },
      { kind: 'workout', workoutRef: 'c' },
    ],
  },
}

test('rolls back after the second workout and persists one routine across concurrent retries', async () => {
  const db = createDb()
  const repo = new CoachDraftRepository(db)
  const input = { revision: 'revision-1', draft, request, scope: getProfileScope() }
  db.failOnWorkout = 2
  await expect(repo.save(input)).rejects.toThrow('injected failure')
  expect(db.sql.prepare('SELECT count(*) AS n FROM workouts').get().n).toBe(0)
  expect(db.sql.prepare('SELECT count(*) AS n FROM coach_draft_saves').get().n).toBe(0)
  db.failOnWorkout = 0
  const [first, second] = await Promise.all([repo.save(input), repo.save(input)])
  expect(first).toEqual(second)
  expect(await new CoachDraftRepository(db).save(input)).toEqual(first)
  expect(db.sql.prepare('SELECT count(*) AS n FROM workouts').get().n).toBe(3)
  const pattern = JSON.parse(db.sql.prepare('SELECT pattern FROM routines').get().pattern)
  expect(pattern.map((day) => day.workoutId)).toEqual([
    first.workoutIds[0],
    null,
    first.workoutIds[1],
    first.workoutIds[2],
  ])
  const template = JSON.parse(
    db.sql.prepare('SELECT workout_template FROM workouts WHERE id = ?').get(first.workoutIds[1])
      .workout_template
  )
  expect(template.exercises[0].coachPrescription).toEqual(
    draft.workouts[1].exercises[0] && {
      sets: draft.workouts[1].exercises[0].sets,
      guidance: draft.workouts[1].exercises[0].guidance,
    }
  )
  await expect(
    repo.save({ ...input, draft: { ...draft, assumptions: ['changed'] } })
  ).rejects.toThrow('different content')
  db.sql.close()
})
test('does not write after the captured profile changes', async () => {
  const db = createDb()
  const repo = new CoachDraftRepository(db)
  const scope = getProfileScope()
  setActiveProfileOwner('account:other')
  await expect(repo.save({ revision: 'stale', draft, request, scope })).rejects.toThrow('Profile changed')
  expect(db.sql.prepare('SELECT count(*) AS n FROM workouts').get().n).toBe(0)
  setActiveProfileOwner('local:device')
  db.sql.close()
})

test('saves V2 solved explicit rest and rejects changing it before any write', async () => {
  const { createInitialCoachState, applyBriefUpdate } = require('../../../../coach/src/v2/stateReducer')
  const { solveWorkoutBrief } = require('../../../../coach/src/v2/workoutSolver')
  const { getCoachCatalog } = require('../../../../coach/src/v2/catalogPool')
  const reqText = 'Create 2 chest exercises, full gym, 2 sets of 8 reps, rest 90 seconds.'
  const state = applyBriefUpdate(createInitialCoachState(), {
    action: 'update_brief',
    split: 'single',
    focus: 'push',
    equipment: 'full_gym',
    exerciseCountMin: 2,
    exerciseCountMax: 2,
    setsMin: 2,
    setsMax: 2,
    repsMin: 8,
    repsMax: 8,
    restSeconds: 90,
  })
  const pool = getCoachCatalog().map((ex) => ({
    id: ex.id,
    name: ex.name,
    primaryMuscles: ex.primaryMuscles,
    secondaryMuscles: ex.secondaryMuscles,
    mechanic: ex.effectiveMechanic,
    equipment: ex.equipment,
    category: ex.category,
    level: ex.level,
    force: ex.force,
    setupReviewStatus: ex.homeSetupReviewed ? 'reviewed' : 'unknown',
    tags: ex.contraindications,
    priority: ex.coachTier === 'core' ? 4 : 1,
  }))
  const solved = solveWorkoutBrief(state, pool)
  expect(solved.report.ok).toBe(true)
  const solvedDraft = solved.draft
  for (const ex of solvedDraft.workout.exercises) {
    for (const set of ex.sets) set.load = { kind: 'kilograms', value: 10 }
  }
  const db = createDb()
  try {
    const repo = new CoachDraftRepository(db)
    const input = { revision: 'explicit-rest', draft: solvedDraft, request: reqText, coachState: state, scope: getProfileScope() }
    const edited = structuredClone(solvedDraft)
    edited.workout.exercises[0].guidance.restSeconds = 60
    await expect(repo.save({ ...input, draft: edited })).rejects.toThrow(/rest/i)
    expect(db.sql.prepare('SELECT count(*) AS n FROM workouts').get().n).toBe(0)
    const saved = await repo.save(input)
    const row = db.sql.prepare('SELECT workout_template FROM workouts WHERE id = ?').get(saved.workoutIds[0])
    const template = JSON.parse(row.workout_template)
    expect(template.exercises.every((ex) => ex.coachPrescription.guidance.restSeconds === 90)).toBe(true)
  } finally {
    db.sql.close()
  }
})

test('review saver rejects an edited workout outside the V2 coachState exercise count before any persistence', async () => {
  const { createInitialCoachState, applyBriefUpdate } = require('../../../../coach/src/v2/stateReducer')
  const { solveWorkoutBrief } = require('../../../../coach/src/v2/workoutSolver')
  const { getCoachCatalog } = require('../../../../coach/src/v2/catalogPool')
  const { createReviewSaver } = require('../../../../coach/src/reviewSave')
  const reqText = 'Create at least 3 and at most 4 exercises, full gym.'
  const state = applyBriefUpdate(createInitialCoachState(), {
    action: 'update_brief',
    split: 'single',
    equipment: 'full_gym',
    exerciseCountMin: 3,
    exerciseCountMax: 4,
  })
  const pool = getCoachCatalog().map((ex) => ({
    id: ex.id,
    name: ex.name,
    primaryMuscles: ex.primaryMuscles,
    secondaryMuscles: ex.secondaryMuscles,
    mechanic: ex.effectiveMechanic,
    equipment: ex.equipment,
    category: ex.category,
    level: ex.level,
    force: ex.force,
    setupReviewStatus: ex.homeSetupReviewed ? 'reviewed' : 'unknown',
    tags: ex.contraindications,
    priority: ex.coachTier === 'core' ? 4 : 1,
  }))
  const solved = solveWorkoutBrief(state, pool)
  expect(solved.report.ok).toBe(true)
  const response = structuredClone(solved.draft)
  response.workout.exercises.splice(2)
  const db = createDb()
  try {
    const save = createReviewSaver(db, getProfileScope(), () => true)
    await expect(save(response, 'count-review', reqText, state)).rejects.toThrow(/outside 3-4/i)
    expect(db.sql.prepare('SELECT count(*) AS n FROM coach_draft_saves').get().n).toBe(0)
    expect(db.sql.prepare('SELECT count(*) AS n FROM workouts').get().n).toBe(0)
  } finally {
    db.sql.close()
  }
})

test('saves a V2 PPL routine draft and persists all three workouts', async () => {
  const { createInitialCoachState, applyBriefUpdate } = require('../../../../coach/src/v2/stateReducer')
  const { solveWorkoutBrief } = require('../../../../coach/src/v2/workoutSolver')
  const { getCoachCatalog } = require('../../../../coach/src/v2/catalogPool')
  const { createReviewSaver } = require('../../../../coach/src/reviewSave')
  const state = applyBriefUpdate(createInitialCoachState(), {
    action: 'update_brief',
    split: 'ppl',
    equipment: 'full_gym',
  })
  const pool = getCoachCatalog().map((ex) => ({
    id: ex.id,
    name: ex.name,
    primaryMuscles: ex.primaryMuscles,
    secondaryMuscles: ex.secondaryMuscles,
    mechanic: ex.effectiveMechanic,
    equipment: ex.equipment,
    category: ex.category,
    level: ex.level,
    force: ex.force,
    setupReviewStatus: ex.homeSetupReviewed ? 'reviewed' : 'unknown',
    tags: ex.contraindications,
    priority: ex.coachTier === 'core' ? 4 : 1,
  }))
  const solved = solveWorkoutBrief(state, pool)
  expect(solved.report.ok).toBe(true)
  const reviewed = structuredClone(solved.draft)
  for (const w of reviewed.workouts) {
    for (const ex of w.exercises) {
      for (const set of ex.sets) {
        if (set.kind === 'strength' && set.load.kind === 'user_selected') {
          set.load = { kind: 'kilograms', value: 20 }
        }
      }
    }
  }
  const db = createDb()
  try {
    const saved = await createReviewSaver(db, getProfileScope(), () => true)(
      reviewed,
      'ppl-review',
      'Build a PPL routine, full gym',
      state
    )
    expect(saved.workoutIds).toHaveLength(3)
    expect(saved.routineId).toBeTruthy()
    expect(db.sql.prepare('SELECT count(*) AS n FROM workouts').get().n).toBe(3)
    expect(db.sql.prepare('SELECT count(*) AS n FROM routines').get().n).toBe(1)
  } finally {
    db.sql.close()
  }
})

test('draftAdapter persists preparation without schedule and rejects duplicate exercises', () => {
  const { adaptCoachDraft } = require('../../../../coach/src/draftAdapter')
  const withPrepOnly = {
    version: 1,
    kind: 'workout_draft',
    assumptions: [],
    workout: {
      ref: 'w1',
      title: 'Prep Workout',
      preparation: [{ kind: 'warmup', description: 'Easy movement', durationSeconds: 180 }],
      exercises: [
        {
          catalogId: exercise.id,
          sets: [{ kind: 'strength', repetitions: 10, load: { kind: 'bodyweight' } }],
        },
      ],
    },
  }
  const adapted = adaptCoachDraft(withPrepOnly, 'device')
  expect(adapted.workouts[0].coachSchedule).toEqual({
    preparation: [{ kind: 'warmup', description: 'Easy movement', durationSeconds: 180 }],
    estimatedSeconds: 300,
    transitionSeconds: 0,
  })

  const duplicate = structuredClone(withPrepOnly)
  duplicate.workout.exercises.push(structuredClone(duplicate.workout.exercises[0]))
  expect(() => adaptCoachDraft(duplicate, 'device')).toThrow(/Duplicate exercise/)
})

test('reviewSave rejects empty reviewId and non-review CoachResponse kinds', async () => {
  const { createReviewSaver } = require('../../../../coach/src/reviewSave')
  const db = createDb()
  try {
    const save = createReviewSaver(db, getProfileScope(), () => true)
    await expect(save(draft, '   ', request)).rejects.toThrow(/review ID is required/i)
    await expect(
      save(
        { version: 1, kind: 'answer', blocks: [{ kind: 'text', text: 'Hi', evidence: [] }], limitations: [] },
        'rev-1',
        request
      )
    ).rejects.toThrow(/titles and set values/i)
  } finally {
    db.sql.close()
  }
})

test.each(['SEQUENTIAL', 'WEEKLY_COMPLETION'])(
  'confirms an append once and preserves the %s routine and workouts',
  async (type) => {
    const db = createDb()
    db.sql.exec(`ALTER TABLE routines ADD COLUMN is_deleted INTEGER DEFAULT 0;
    ALTER TABLE workouts ADD COLUMN is_deleted INTEGER DEFAULT 0;
    INSERT INTO workouts (id, title, workout_template) VALUES ('old','Push','legacy');`)
    const pattern = [{ dayIndex: 1, dayType: 'WORKOUT', workoutId: 'old', note: 'keep' }]
    if (type === 'SEQUENTIAL') pattern.push({ dayIndex: 2, dayType: 'REST', workoutId: null })
    db.sql
      .prepare(
        `INSERT INTO routines (id,name,routine_type,pattern,updated_at,is_active)
    VALUES ('r','PPL',?,?,'v1',1)`
      )
      .run(type, JSON.stringify(pattern))
    const additions = {
      ...draft,
      workouts: draft.workouts.slice(0, 2),
      appendTo: { id: 'r', title: 'PPL', updatedAt: 'v1', pattern: JSON.stringify(pattern) },
      routine:
        type === 'SEQUENTIAL'
          ? { type, title: 'PPL', days: [draft.routine.days[0], draft.routine.days[2]] }
          : { type, title: 'PPL', workoutRefs: ['a', 'b'] },
    }
    const input = {
      revision: 'add',
      draft: additions,
      scope: getProfileScope(),
      request: 'append push and pull',
    }
    const repo = new CoachDraftRepository(db)
    const result = await repo.save(input)
    expect(await repo.save(input)).toEqual(result)
    expect(result.routineId).toBe('r')
    await expect(repo.save({ ...input, revision: 'stale' })).rejects.toThrow(
      /changed or was deleted/
    )
    expect(db.sql.prepare('SELECT count(*) n FROM workouts').get().n).toBe(3)
    expect(
      db.sql.prepare("SELECT workout_template FROM workouts WHERE id='old'").get().workout_template
    ).toBe('legacy')
    const rows = db.sql.prepare('SELECT * FROM routines').all()
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ name: 'PPL', is_active: 1, routine_type: type })
    expect(JSON.parse(rows[0].pattern)).toEqual([
      ...pattern,
      ...result.workoutIds.map((workoutId, i) => ({
        dayIndex: pattern.length + i + 1,
        dayType: 'WORKOUT',
        workoutId,
      })),
    ])
  }
)

test.each([
  ['SEQUENTIAL', ['4 total', 'Push'], ['Push']],
  ['WEEKLY_COMPLETION', ['both extra days'], ['Push', 'Pull']],
])('appends only the confirmed additions to a real %s PPL review', async (type, choice, titles) => {
  const { messages, savedPpl } = require('../../../../coach/benchmarks/savedRoutineReplay')
  const { runCoachV2Turn } = require('../../../../coach/src/v2/coachLoop')
  const { createReviewSaver } = require('../../../../coach/src/reviewSave')
  const db = createDb()
  try {
    const library = savedPpl()
    const routine = library.routines[0]
    routine.routineType = type
    if (type === 'SEQUENTIAL') routine.pattern.push({ dayIndex: 4, dayType: 'REST', workoutId: null })
    db.sql.exec('ALTER TABLE routines ADD COLUMN is_deleted INTEGER DEFAULT 0; ALTER TABLE workouts ADD COLUMN is_deleted INTEGER DEFAULT 0')
    for (const w of library.workouts) db.sql.prepare('INSERT INTO workouts (id, title, workout_template) VALUES (?,?,?)').run(w.id,w.title,JSON.stringify(w.workoutTemplate))
    db.sql.prepare('INSERT INTO routines (id,name,routine_type,pattern,updated_at,is_active) VALUES (?,?,?,?,?,1)').run(routine.id,routine.name,type,JSON.stringify(routine.pattern),routine.updatedAt)
    let result
    for (const message of [...messages.slice(1,3),...choice]) {
      result = await runCoachV2Turn({ message, state:result?.state, readLibrary:async()=>library, signal:new AbortController().signal,isCurrentProfile:()=>true,brain:{act:jest.fn(),narrate:jest.fn()} })
    }
    const reviewed = structuredClone(result.response)
    expect(reviewed.workouts.map(w=>w.title)).toEqual(titles)
    for (const day of reviewed.workouts) {
      for (const exercise of day.exercises) {
        for (const set of exercise.sets) {
          if (set.load?.kind === 'user_selected') set.load = {kind:'kilograms',value:15}
        }
      }
    }
    const save = createReviewSaver(db,getProfileScope(),()=>true)
    const saved = await save(reviewed,'live-replay',choice.at(-1),result.state)
    expect(saved.routineId).toBe(routine.id)
    expect(saved.workoutIds).toHaveLength(titles.length)
    const records = db.sql.prepare('SELECT * FROM routines').all()
    expect(records).toHaveLength(1)
    expect(JSON.parse(records[0].pattern)).toEqual([...routine.pattern,...saved.workoutIds.map((workoutId,i)=>({dayType:'WORKOUT',dayIndex:routine.pattern.length+i+1,workoutId}))])
    for (const w of library.workouts) expect(JSON.parse(db.sql.prepare('SELECT workout_template FROM workouts WHERE id=?').get(w.id).workout_template)).toEqual(w.workoutTemplate)
  } finally {db.sql.close()}
})

test('appends to routines with untrimmed names, empty routine_type, and gapped dayIndex without duplicating indices', async () => {
  const db = createDb()
  try {
    db.sql.exec(`ALTER TABLE routines ADD COLUMN is_deleted INTEGER DEFAULT 0;
    ALTER TABLE workouts ADD COLUMN is_deleted INTEGER DEFAULT 0;
    INSERT INTO workouts (id, title, workout_template) VALUES ('old1','Push','{}'), ('old2','Pull','{}');`)
    const pattern = [
      { dayIndex: 1, dayType: 'WORKOUT', workoutId: 'old1' },
      { dayIndex: 3, dayType: 'WORKOUT', workoutId: 'old2' },
    ]
    db.sql
      .prepare(
        `INSERT INTO routines (id, name, routine_type, pattern, updated_at, is_active)
         VALUES ('r-space', ' PPL ', '', ?, 'v1', 1)`
      )
      .run(JSON.stringify(pattern))
    const repo = new CoachDraftRepository(db)
    const result = await repo.save({
      revision: 'add-gapped',
      request: 'append legs',
      scope: getProfileScope(),
      draft: {
        ...draft,
        workouts: draft.workouts.slice(0, 1),
        appendTo: {
          id: 'r-space',
          title: ' PPL ',
          updatedAt: 'v1',
          pattern: JSON.stringify(pattern),
        },
        routine: { type: 'SEQUENTIAL', title: 'PPL', days: [draft.routine.days[0]] },
      },
    })
    expect(result.routineId).toBe('r-space')
    const savedPattern = JSON.parse(
      db.sql.prepare("SELECT pattern FROM routines WHERE id = 'r-space'").get().pattern
    )
    expect(savedPattern.map((d) => d.dayIndex)).toEqual([1, 3, 4])
  } finally {
    db.sql.close()
  }
})

test('rejects corrupted routine JSON cleanly as stale and blocks non-local-only sync mode', async () => {
  const { launchFacade } = require('../../features/launch/launchFacade')
  const db = createDb()
  try {
    db.sql.exec(`ALTER TABLE routines ADD COLUMN is_deleted INTEGER DEFAULT 0;
    ALTER TABLE workouts ADD COLUMN is_deleted INTEGER DEFAULT 0;
    INSERT INTO routines (id, name, routine_type, pattern, updated_at, is_active)
    VALUES ('r-bad', 'PPL', 'SEQUENTIAL', '{not-json', 'v1', 1);`)
    const repo = new CoachDraftRepository(db)
    const baseInput = {
      revision: 'bad-json',
      request: 'append legs',
      scope: getProfileScope(),
      draft: {
        ...draft,
        workouts: draft.workouts.slice(0, 1),
        appendTo: { id: 'r-bad', title: 'PPL', updatedAt: 'v1', pattern: '{not-json' },
        routine: { type: 'SEQUENTIAL', title: 'PPL', days: [draft.routine.days[0]] },
      },
    }
    await expect(repo.save(baseInput)).rejects.toThrow(/changed or was deleted/)

    launchFacade.sync.queueMode.mockReturnValueOnce('outbox')
    await expect(repo.save({ ...baseInput, revision: 'wrong-sync' })).rejects.toThrow(/local-only/)
  } finally {
    launchFacade.sync.queueMode.mockReturnValue('local-only')
    db.sql.close()
  }
})
