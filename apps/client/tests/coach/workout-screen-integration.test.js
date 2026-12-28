jest.mock('lucide-react-native', () => new Proxy({}, { get: (_, name) => name }))
jest.mock('uniwind', () => ({
  useCSSVariable: (names) => names.map((name) => ({
    '--color-background': '#faf7fc',
    '--color-accent': '#624572',
    '--color-surface': '#f0e9f5',
  })[name] ?? '#2d2235'),
}))
jest.mock('../../stores/authStore', () => { const state = { isProfileTransitioning: false, isDeviceDataErasing: false }; const useAuthStore = selector => selector(state); useAuthStore.getState = () => state; useAuthStore.subscribe = () => () => {}; return { useAuthStore } })
jest.mock('../../lib/sync', () => ({ syncEngine: { resolveId: (_, id) => id, withIdRemapLock: fn => fn(), enqueue: async () => {}, scheduleQueueProcessing: () => {} } }))
jest.mock('../../lib/db/connection', () => ({ getDatabase: async () => mockDb }))
jest.mock('../../lib/db/ProfileSQLiteProvider', () => ({ useProfileDatabase: () => mockDb, useProfileDatabaseCleanup: () => {} }))
jest.mock('../../utils/haptics', () => ({ haptics: { success: () => {} } }))
jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'))
jest.mock('../../../../coach/src/runtime/modelFiles', () => ({
  getVerifiedModel: async ({ sha256 }) => ({ kind: 'ready', artifact: { sha256 } }),
}))
jest.mock('../../../../coach/src/runtime/llamaRuntime', () => ({
  llamaCoachRuntime: {
    load: async (artifact, options) => {
      const purpose = options?.adapter ? 'extraction' : 'general'
      mockModelEvents?.push(['load', purpose, artifact.sha256, options?.adapter?.sha256])
      return {
        kind: 'ready',
        session: {
          appendSystemMessage: async () => {},
          appendUserMessage: async (message) => { mockAppendedMessages?.push(message) },
          generate: async () => {
            mockModelEvents?.push(['generate', purpose])
            return { kind: 'final', content: await mockOutputs.shift() }
          },
          cancel: () => {},
          dispose: async () => { mockModelEvents?.push(['dispose', purpose]) },
        },
      }
    },
  },
}))
jest.mock('expo-router', () => ({ useRouter: () => ({ back: () => {} }) }))
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) }))
jest.mock('@tanstack/react-query', () => ({ useQueryClient: () => ({ invalidateQueries: async () => {} }) }))
const React = require('react')
const { AppState, DeviceEventEmitter } = require('react-native')
const { act, create } = require('react-test-renderer')
const { DatabaseSync } = require('node:sqlite')
const { useRunningWorkoutStore } = require('../../features/workout-session/stores/runningWorkoutStore')
const { WorkoutRepository } = require('../../lib/repositories/WorkoutRepository')
const { CoachConversationRepository } = require('../../../../coach/src/conversations')
const { activeCoachModel, progressionExtractionModel } = require('../../../../coach/src/runtime/modelManifest')
const priorBaseUrl = process.env.EXPO_PUBLIC_COACH_PROGRESSION_BASE_URL
const priorAdapterUrl = process.env.EXPO_PUBLIC_COACH_PROGRESSION_ADAPTER_URL
process.env.EXPO_PUBLIC_COACH_PROGRESSION_BASE_URL = 'https://example.test/base.gguf'
process.env.EXPO_PUBLIC_COACH_PROGRESSION_ADAPTER_URL = 'https://example.test/adapter.gguf'
const AsyncStorage = require('@react-native-async-storage/async-storage')
const { COACH_NOTICE_ACCEPTED_KEY } = require('../../../../coach/src/noticeAcceptance')
const { CoachScreen } = require('../../features/coach/components/CoachScreen')
if (priorBaseUrl === undefined) delete process.env.EXPO_PUBLIC_COACH_PROGRESSION_BASE_URL
else process.env.EXPO_PUBLIC_COACH_PROGRESSION_BASE_URL = priorBaseUrl
if (priorAdapterUrl === undefined) delete process.env.EXPO_PUBLIC_COACH_PROGRESSION_ADAPTER_URL
else process.env.EXPO_PUBLIC_COACH_PROGRESSION_ADAPTER_URL = priorAdapterUrl
AppState.addEventListener.mockImplementation((event, listener) =>
  DeviceEventEmitter.addListener(event, listener)
)
let mockDb, mockOutputs, mockModelEvents, mockAppendedMessages
const flush = async () => { for (let i = 0; i < 20; i++) await new Promise(resolve => setImmediate(resolve)) }

beforeEach(async () => {
  await AsyncStorage.setItem(COACH_NOTICE_ACCEPTED_KEY, '1')
})

async function sendMessage(tree, message) {
  await act(async () => {
    tree.root.findByProps({ accessibilityLabel: 'Message Coach' }).props.onChangeText(message)
  })
  await act(async () => {
    tree.root.findByProps({ accessibilityLabel: 'Send message' }).props.onPress()
    await flush()
  })
}

test('Coach releases the general model for one extraction, then restores it for general advice', async () => {
  const sql = new DatabaseSync(':memory:')
  sql.exec(`CREATE TABLE coach_conversations(id TEXT PRIMARY KEY, updated_at TEXT, items_json TEXT);
    CREATE TABLE workout_records(id TEXT PRIMARY KEY, created_at TEXT, start_time TEXT, exercise_records TEXT, is_deleted INTEGER DEFAULT 0);`)
  sql.exec(require('../../lib/db/historyIndex').historyMigration)
  mockDb = {
    getFirstAsync: async (query, ...params) => sql.prepare(query).get(...params) ?? null,
    getAllAsync: async (query, ...params) => sql.prepare(query).all(...params),
    runAsync: async (query, ...params) => sql.prepare(query).run(...params),
  }
  mockModelEvents = []
  mockOutputs = [
    { current_kg: 40, next_kg: 45, completed_reps: [8, 8], min_reps: 8, max_reps: 10, reps_in_reserve: 2 },
    { intent: 'coach_qa' },
    { text: 'Use a rest interval that lets you repeat the intended effort.' },
  ]
  let tree
  try {
    await act(async () => { tree = create(React.createElement(CoachScreen)); await flush() })
    await sendMessage(tree, 'Review my progression for Sled Push: I used 40 kg for 8 and 8 reps. My target is 8 to 10 reps. The next weight is 45 kg. I had 2 reps left.')
    expect(JSON.stringify(tree.toJSON())).toContain('Working weight: 40 kg.')
    await sendMessage(tree, 'Confirm progression')
    expect(JSON.stringify(tree.toJSON())).toContain('Keep 40 kg and aim to add one rep')
    await sendMessage(tree, 'How long should I rest?')
    expect(JSON.stringify(tree.toJSON())).toContain('Use a rest interval')
    expect(mockModelEvents).toEqual([
      ['load', 'general', activeCoachModel.sha256, undefined],
      ['dispose', 'general'],
      ['load', 'extraction', progressionExtractionModel.base.sha256, progressionExtractionModel.adapter.sha256],
      ['generate', 'extraction'],
      ['dispose', 'extraction'],
      ['load', 'general', activeCoachModel.sha256, undefined],
      ['generate', 'general'],
      ['generate', 'general'],
    ])
  } finally {
    if (tree) await act(async () => tree.unmount())
    mockModelEvents = undefined
    sql.close()
  }
})

test('Coach restores readiness when returning to the app with a draft', async () => {
  mockDb = { getAllAsync: async () => [], runAsync: async () => {} }
  let tree
  try {
    await act(async () => {
      tree = create(React.createElement(CoachScreen))
      await flush()
    })
    await act(async () => {
      tree.root.findByProps({ accessibilityLabel: 'Message Coach' }).props.onChangeText('My draft')
    })
    const sendButton = () => tree.root.findByProps({ accessibilityLabel: 'Send message' })
    expect(sendButton().props.accessibilityState.disabled).toBe(false)
    for (const state of ['inactive', 'background', 'active']) {
      await act(async () => {
        DeviceEventEmitter.emit('change', state)
        await flush()
      })
      expect(sendButton().props.accessibilityState.disabled).toBe(false)
    }
    expect(tree.root.findByProps({ accessibilityLabel: 'Message Coach' }).props.value).toBe('My draft')
  } finally {
    if (tree) await act(async () => tree.unmount())
  }
})

test('Coach displays and saves the model’s rest advice when the phone locks during generation', async () => {
  const sql = new DatabaseSync(':memory:')
  sql.exec('CREATE TABLE coach_conversations(id TEXT PRIMARY KEY, updated_at TEXT, items_json TEXT)')
  mockDb = {
    getFirstAsync: async (query, ...params) => sql.prepare(query).get(...params) ?? null,
    getAllAsync: async (query, ...params) => sql.prepare(query).all(...params),
    runAsync: async (query, ...params) => sql.prepare(query).run(...params),
  }
  const { promise, resolve: finishGeneration } = Promise.withResolvers()
  mockOutputs = [{ intent: 'coach_qa' }, promise]
  const reply = 'If you mean between sets, take longer rests for heavy strength work than for lighter sets.'
  let tree
  try {
    await act(async () => {
      tree = create(React.createElement(CoachScreen))
      await flush()
    })
    await sendMessage(tree, 'How long should I rest?')
    expect(tree.root.findByProps({ accessibilityLabel: 'Stop generation' }).props.disabled).toBe(false)

    await act(async () => {
      DeviceEventEmitter.emit('change', 'inactive')
      DeviceEventEmitter.emit('change', 'background')
      await flush()
      finishGeneration({ text: reply })
      await flush()
      const { id } = sql.prepare('SELECT id FROM coach_conversations').get()
      const items = await new CoachConversationRepository(mockDb).load(id)
      expect(items.map((item) => item.kind)).toEqual(['user', 'response'])
      expect(items[1].response.blocks).toEqual([{ kind: 'text', text: reply, evidence: [] }])
      DeviceEventEmitter.emit('change', 'active')
      await flush()
    })
    expect(JSON.stringify(tree.toJSON())).toContain(reply)
  } finally {
    finishGeneration()
    if (tree) await act(async () => tree.unmount())
    sql.close()
  }
})

test('Coach shows three staggered dots while generating and stops from the composer', async () => {
  mockDb = { getAllAsync: async () => [], runAsync: async () => {} }
  const { promise, resolve: finishGeneration } = Promise.withResolvers()
  mockOutputs = [promise]
  let tree
  try {
    await act(async () => {
      tree = create(React.createElement(CoachScreen))
      await flush()
    })
    await sendMessage(tree, 'How long should I rest?')

    const indicator = tree.root.findByProps({ accessibilityLabel: 'Coach is thinking' })
    const dots = indicator.findAll(
      (node) =>
        typeof node.type === 'string' && node.props.style?.animationIterationCount === 'infinite'
    )
    expect(dots).toHaveLength(3)
    expect(new Set(dots.map((dot) => dot.props.style.animationDelay)).size).toBe(3)
    expect(JSON.stringify(tree.toJSON())).not.toContain('"Cancel"')

    await act(async () => {
      tree.root.findByProps({ accessibilityLabel: 'Stop generation' }).props.onPress()
      finishGeneration()
      await flush()
    })
    expect(tree.root.findAllByProps({ accessibilityLabel: 'Coach is thinking' })).toHaveLength(0)
    expect(JSON.stringify(tree.toJSON())).toContain(
      'Cancelled. Start a new conversation to continue.'
    )
  } finally {
    finishGeneration()
    if (tree) await act(async () => tree.unmount())
  }
})

test('running correction persists and replacement updates Coach V2 history lookup observations while preserving prior reply', async () => {
  const sql = new DatabaseSync(':memory:')
  sql.exec(`CREATE TABLE workouts(id TEXT PRIMARY KEY,title TEXT,notes TEXT,created_at TEXT,updated_at TEXT,workout_template TEXT,is_synced INTEGER,is_deleted INTEGER DEFAULT 0,server_version INTEGER,synced_at TEXT); CREATE TABLE workout_records(id TEXT PRIMARY KEY,workout_id TEXT,workout_title TEXT,notes TEXT,created_at TEXT,start_time TEXT,exercise_records TEXT,is_synced INTEGER,is_deleted INTEGER DEFAULT 0,synced_at TEXT,local_set_details TEXT); CREATE TABLE coach_conversations(id TEXT PRIMARY KEY,updated_at TEXT,items_json TEXT);`)
  sql.exec(require('../../lib/db/historyIndex').historyMigration)
  mockDb = { getFirstAsync: async (q, ...p) => sql.prepare(q).get(...p) ?? null, getAllAsync: async (q, ...p) => sql.prepare(q).all(...p), runAsync: async (q, ...p) => sql.prepare(q).run(...p), withTransactionAsync: async fn => { sql.exec('BEGIN'); try { await fn(); sql.exec('COMMIT') } catch (e) { sql.exec('ROLLBACK'); throw e } } }
  sql.prepare('INSERT INTO workouts(id,title,created_at,workout_template,is_deleted) VALUES(?,?,?,?,0)').run('w', 'Test', new Date().toISOString(), JSON.stringify({ exercises: [{ exerciseId: 'pull', exerciseTitle: 'Pull-ups' }] }))
  const store = useRunningWorkoutStore
  async function record(weight) {
    store.getState().startWorkout({ id: 'w', name: 'Test', exercises: [{ id: 'pull', sessionId: 's', sets: 1, reps: 8, category: 'STRENGTH' }] })
    store.getState().updateExerciseSet('s', 's-set-1', 7, 55)
    store.getState().completeSet('s', 's-set-1')
    store.getState().updateExerciseSet('s', 's-set-1', 8, weight)
    return store.getState().stopWorkout()
  }
  let tree
  try {
    const first = await record(0)
    mockAppendedMessages = []
    mockOutputs = []
    await act(async () => { tree = create(React.createElement(CoachScreen)); await flush() })
    async function ask(replyText) {
      mockOutputs.push(
        { action: 'lookup', tool: 'history', query: 'Pull-ups in the last 30 days' },
        { text: replyText }
      )
      await sendMessage(tree, 'What were my latest Pull-ups sets in the last 30 days?')
    }
    await ask('You logged 1 session, 8 reps, 0 kg volume.')
    expect(mockAppendedMessages.at(-1)).toContain('0 kg external volume')
    expect(JSON.stringify(tree.toJSON())).toContain('0 kg volume')
    await new WorkoutRepository(mockDb).deleteRecord(first.workoutRecord.id)
    await record(25)
    await ask('You logged 1 session, 8 reps, 200 kg volume.')
    expect(mockAppendedMessages.at(-1)).toContain('200 kg external volume')
    const rendered = JSON.stringify(tree.toJSON())
    expect(rendered).toContain('0 kg volume')
    expect(rendered).toContain('200 kg volume')
  } finally { if (tree) await act(async () => tree.unmount()); mockAppendedMessages = undefined; store.getState().reset(); sql.close() }
})

test('Coach updates a saved workout only after confirmation', async () => {
  const sql = new DatabaseSync(':memory:')
  sql.exec(`
    CREATE TABLE workouts(id TEXT PRIMARY KEY, title TEXT, notes TEXT, created_at TEXT, updated_at TEXT, workout_template TEXT, is_synced INTEGER, is_deleted INTEGER DEFAULT 0, server_version INTEGER, synced_at TEXT);
    CREATE TABLE routines(id TEXT PRIMARY KEY, name TEXT, description TEXT, user_id TEXT, routine_type TEXT, pattern TEXT, start_date TEXT, created_at TEXT, updated_at TEXT, is_active INTEGER, is_synced INTEGER, is_deleted INTEGER DEFAULT 0, server_version INTEGER, synced_at TEXT);
    CREATE TABLE coach_conversations(id TEXT PRIMARY KEY, updated_at TEXT, items_json TEXT);
    CREATE TABLE coach_draft_saves(revision TEXT PRIMARY KEY, draft_json TEXT NOT NULL, result_json TEXT NOT NULL);
  `)
  mockDb = {
    getFirstAsync: async (query, ...params) => sql.prepare(query).get(...params) ?? null,
    getAllAsync: async (query, ...params) => sql.prepare(query).all(...params),
    runAsync: async (query, ...params) => sql.prepare(query).run(...params),
    withTransactionAsync: async (run) => {
      sql.exec('BEGIN')
      try {
        await run()
        sql.exec('COMMIT')
      } catch (error) {
        sql.exec('ROLLBACK')
        throw error
      }
    },
  }
  const now = '2026-11-23T12:00:00.000Z'
  const template = {
    id: 'w',
    createdAt: now,
    updatedAt: now,
    exercises: [
      {
        exerciseId: 'exercise',
        exerciseTitle: 'Push-Up',
        category: 'STRENGTH',
        reps: [8],
        weight: [0],
      },
    ],
  }
  sql
    .prepare(
      'INSERT INTO workouts(id, title, created_at, updated_at, workout_template) VALUES (?, ?, ?, ?, ?)'
    )
    .run('w', 'Core A', now, now, JSON.stringify(template))
  let tree
  try {
    mockOutputs = []
    await act(async () => {
      tree = create(React.createElement(CoachScreen))
      await flush()
    })
    const readWorkouts = sql.prepare('SELECT id, title FROM workouts')
    await sendMessage(tree, 'Rename workout "Core A" to "Core Focus"')
    expect(readWorkouts.all()).toEqual([{ id: 'w', title: 'Core A' }])
    const update = tree.root
      .findAllByProps({ accessibilityLabel: 'Update workout' })
      .find((node) => typeof node.props.onPress === 'function')
    await act(async () => {
      update.props.onPress()
      await flush()
    })
    expect(readWorkouts.all()).toEqual([{ id: 'w', title: 'Core Focus' }])

    const repository = new CoachConversationRepository(mockDb)
    const [summary] = await repository.list()
    expect(summary).toMatchObject({ artifact: 'workout', isEdit: true, saved: true })
    await repository.delete(summary.id)
    expect(sql.prepare('SELECT count(*) AS count FROM coach_draft_saves').get().count).toBe(0)
    expect(readWorkouts.all()).toEqual([{ id: 'w', title: 'Core Focus' }])
  } finally {
    if (tree) await act(async () => tree.unmount())
    sql.close()
  }
})

test('Coach hydrates reopened conversations and passes recent turns to Coach V2', async () => {
  const sql = new DatabaseSync(':memory:')
  sql.exec('CREATE TABLE coach_conversations(id TEXT PRIMARY KEY, updated_at TEXT, items_json TEXT)')
  mockDb = {
    getFirstAsync: async (query, ...params) => sql.prepare(query).get(...params) ?? null,
    getAllAsync: async (query, ...params) => sql.prepare(query).all(...params),
    runAsync: async (query, ...params) => sql.prepare(query).run(...params),
  }
  mockAppendedMessages = []
  mockOutputs = [
    { action: 'reply', text: 'Rest 2 to 3 minutes for heavy squats.' },
    { action: 'reply', text: 'Use 1 to 2 minutes for lighter accessory sets.' },
    { action: 'reply', text: 'Add reps before increasing load.' },
  ]
  let tree
  try {
    await act(async () => { tree = create(React.createElement(CoachScreen)); await flush() })
    await sendMessage(tree, 'How long should I rest between heavy squat sets?')
    await sendMessage(tree, 'What about lighter accessory sets?')
    await sendMessage(tree, 'How should I progress my reps?')

    // Reopen the persisted conversation in a fresh CoachScreen session: prior turns are passed as recent context.
    const { id } = sql.prepare('SELECT id FROM coach_conversations').get()
    await act(async () => tree.unmount())
    tree = undefined
    mockAppendedMessages = []
    mockOutputs = [
      { action: 'reply', text: 'Yes, keep 1 to 2 reps in reserve.' },
      { action: 'reply', text: 'Start with a couple of lighter warm-up sets.' },
    ]
    await act(async () => { tree = create(React.createElement(CoachScreen)); await flush() })
    await act(async () => {
      tree.root.findByProps({ accessibilityLabel: 'Open chat history' }).props.onPress()
      await flush()
    })
    const openBtn = tree.root.findAllByProps({ accessibilityRole: 'button' }).find((node) =>
      typeof node.props.accessibilityLabel === 'string' &&
      node.props.accessibilityLabel.startsWith('Open conversation:')
    )
    expect(openBtn).toBeDefined()
    expect(id).toBeTruthy()
    await act(async () => {
      openBtn.props.onPress()
      await flush()
    })
    await sendMessage(tree, 'Should I leave reps in reserve?')
    await sendMessage(tree, 'How should I warm up?')
    expect(mockAppendedMessages[0]).toContain('How should I progress my reps?')
  } finally {
    if (tree) await act(async () => tree.unmount())
    mockAppendedMessages = undefined
    sql.close()
  }
})

test('Coach V2 answers catalog lookup questions using grounded catalog facts', async () => {
  const sql = new DatabaseSync(':memory:')
  sql.exec('CREATE TABLE coach_conversations(id TEXT PRIMARY KEY, updated_at TEXT, items_json TEXT)')
  mockDb = {
    getFirstAsync: async (query, ...params) => sql.prepare(query).get(...params) ?? null,
    getAllAsync: async (query, ...params) => sql.prepare(query).all(...params),
    runAsync: async (query, ...params) => sql.prepare(query).run(...params),
  }
  mockAppendedMessages = []
  mockOutputs = [
    { action: 'lookup', tool: 'catalog', query: 'Romanian Deadlift' },
    { text: 'Romanian Deadlift is a compound barbell hinge targeting the hamstrings.' },
  ]
  let tree
  try {
    await act(async () => { tree = create(React.createElement(CoachScreen)); await flush() })
    await sendMessage(tree, 'What muscles does Romanian Deadlift work?')
    expect(mockAppendedMessages.at(-1)).toContain('Romanian Deadlift')
    expect(JSON.stringify(tree.toJSON())).toContain('hamstrings')
  } finally {
    if (tree) await act(async () => tree.unmount())
    mockAppendedMessages = undefined
    sql.close()
  }
})

test('onboarding prefills Coach without starting generation or committing the draft', async () => {
  mockDb = { getAllAsync: async () => [], runAsync: jest.fn() }
  const setupPrompt = 'Build a 3-day routine with dumbbells.'
  let tree
  try {
    await act(async () => {
      tree = create(React.createElement(CoachScreen, { setupPrompt }))
      await flush()
    })
    expect(tree.root.findByProps({ accessibilityLabel: 'Message Coach' }).props.value).toBe(setupPrompt)
    expect(tree.root.findByProps({ accessibilityLabel: 'Send message' }).props.accessibilityState.disabled).toBe(false)
    expect(mockDb.runAsync).not.toHaveBeenCalled()
  } finally {
    if (tree) await act(async () => tree.unmount())
  }
})

test.each([
  ['Last set felt easy', null, 9],
  ['I had at least 6 more reps in reserve', null, 9],
  ['I still had a ton of reps in the tank. Can we push a bit harder?', 'easy', 9],
  ['I ran out of steam before finishing my reps', 'missed', 7],
])('live feedback in chat previews a change before approval: %s', async (message, intent, reps) => {
  const sql = new DatabaseSync(':memory:')
  sql.exec('CREATE TABLE coach_conversations(id TEXT PRIMARY KEY, updated_at TEXT, items_json TEXT)')
  mockDb = {
    getFirstAsync: async (query, ...params) => sql.prepare(query).get(...params) ?? null,
    getAllAsync: async (query, ...params) => sql.prepare(query).all(...params),
    runAsync: async (query, ...params) => sql.prepare(query).run(...params),
  }
  mockOutputs = intent ? [{ intent }] : []
  mockModelEvents = []
  const done = { id: 'one', weight: 40, reps: 8, completed: true }
  const blank = { id: 'two', weight: null, reps: null, completed: false }
  const bench = { id: 'bench', sessionId: 'ex1', name: 'Bench', category: 'STRENGTH', sessionSets: [done, blank] }
  const previous = useRunningWorkoutStore.getState().runningWorkout
  useRunningWorkoutStore.setState({ runningWorkout: { exercises: [
    { ...bench, id: 'curl', sessionId: 'ex2', sessionSets: [blank] }, bench,
  ] } })
  let tree
  try {
    await act(async () => { tree = create(React.createElement(CoachScreen)); await flush() })
    if (message.includes('6 more')) {
      await sendMessage(tree, 'The last set felt')
      expect(JSON.stringify(tree.toJSON())).toContain('How did that set feel?')
      expect(tree.root.findAllByProps({ accessibilityLabel: 'Apply to this workout only' })).toHaveLength(0)
    }
    await sendMessage(tree, message)
    if (message.includes('6 more')) {
      expect(JSON.stringify(tree.toJSON())).toContain('at least 6 reps in reserve')
    }
    expect(mockModelEvents.some(([action]) => action === 'generate')).toBe(!!intent)
    expect(JSON.stringify(tree.toJSON())).toContain('Next set')
    expect(JSON.stringify(tree.toJSON())).not.toContain('Close Coach')
    const sets = () => useRunningWorkoutStore.getState().runningWorkout.exercises[1].sessionSets
    expect(sets()[1]).toBe(blank)
    await act(async () => tree.root.findByProps({ accessibilityLabel: 'Apply to this workout only' }).props.onPress())
    expect(sets()[0]).toBe(done)
    expect(sets()[1].reps).toBe(reps)
    expect(JSON.stringify(tree.toJSON())).toContain('Applied to this workout only')
  } finally {
    if (tree) await act(async () => tree.unmount())
    useRunningWorkoutStore.setState({ runningWorkout: previous })
    mockModelEvents = undefined
    sql.close()
  }
})
