jest.mock('lucide-react-native', () => new Proxy({}, { get: (_, name) => name }))
jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: { View: require('react-native').View },
  useReducedMotion: () => false,
}))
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
jest.mock('../../features/coach/runtime/modelFiles', () => ({
  getVerifiedModel: async ({ sha256 }) => ({ kind: 'ready', artifact: { sha256 } }),
}))
jest.mock('../../features/coach/runtime/llamaRuntime', () => ({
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
const { CoachConversationRepository } = require('../../features/coach/conversations')
const { activeCoachModel, progressionExtractionModel } = require('../../features/coach/runtime/modelManifest')
const priorBaseUrl = process.env.EXPO_PUBLIC_COACH_PROGRESSION_BASE_URL
const priorAdapterUrl = process.env.EXPO_PUBLIC_COACH_PROGRESSION_ADAPTER_URL
process.env.EXPO_PUBLIC_COACH_PROGRESSION_BASE_URL = 'https://example.test/base.gguf'
process.env.EXPO_PUBLIC_COACH_PROGRESSION_ADAPTER_URL = 'https://example.test/adapter.gguf'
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

test('running correction persists and replacement changes rendered coach metrics while preserving prior reply', async () => {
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
    mockOutputs = []
    await act(async () => { tree = create(React.createElement(CoachScreen)); await flush() })
    async function ask() {
      mockOutputs.push({ intent: 'history_question' }, { type: 'latest', exercise: 'Pull-ups', days: 30 })
      await sendMessage(tree, 'What were my latest Pull-ups sets in the last 30 days?')
    }
    await ask()
    expect(JSON.stringify(tree.toJSON())).toContain('0 kg, 8 reps')
    await new WorkoutRepository(mockDb).deleteRecord(first.workoutRecord.id)
    await record(25)
    await ask()
    const rendered = JSON.stringify(tree.toJSON())
    expect(rendered).toContain('0 kg, 8 reps')
    expect(rendered).toContain('25 kg, 8 reps')
    await act(async () => { await flush() })
    const id = sql.prepare('SELECT id FROM coach_conversations').get().id
    const loaded = await new CoachConversationRepository(mockDb).load(id)
    const replies = loaded.filter(item => item.kind === 'response')
    expect([...replies[0].details.metrics.values()].join(' ')).toContain('0 kg, 8 reps')
    expect([...replies[1].details.metrics.values()].join(' ')).toContain('25 kg, 8 reps')
  } finally { if (tree) await act(async () => tree.unmount()); store.getState().reset(); sql.close() }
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

test('Coach does not duplicate prior conversation context across turns and hydrates reopened conversations once', async () => {
  const sql = new DatabaseSync(':memory:')
  sql.exec('CREATE TABLE coach_conversations(id TEXT PRIMARY KEY, updated_at TEXT, items_json TEXT)')
  mockDb = {
    getFirstAsync: async (query, ...params) => sql.prepare(query).get(...params) ?? null,
    getAllAsync: async (query, ...params) => sql.prepare(query).all(...params),
    runAsync: async (query, ...params) => sql.prepare(query).run(...params),
  }
  mockAppendedMessages = []
  mockOutputs = [
    { intent: 'coach_qa' }, { text: 'Rest 2 to 3 minutes for heavy squats.' },
    { intent: 'coach_qa' }, { text: 'Use 1 to 2 minutes for lighter accessory sets.' },
    { intent: 'coach_qa' }, { text: 'Add reps before increasing load.' },
  ]
  let tree
  try {
    await act(async () => { tree = create(React.createElement(CoachScreen)); await flush() })
    await sendMessage(tree, 'How long should I rest between heavy squat sets?')
    await sendMessage(tree, 'What about lighter accessory sets?')
    await sendMessage(tree, 'How should I progress my reps?')
    const contextMessages = mockAppendedMessages.filter((msg) =>
      msg.startsWith('Previous conversation for context')
    )
    expect(contextMessages).toHaveLength(0)

    // Reopen the persisted conversation in a fresh CoachScreen session: prior context is hydrated once.
    const { id } = sql.prepare('SELECT id FROM coach_conversations').get()
    await act(async () => tree.unmount())
    tree = undefined
    mockAppendedMessages = []
    mockOutputs = [
      { intent: 'coach_qa' }, { text: 'Yes, keep 1 to 2 reps in reserve.' },
      { intent: 'coach_qa' }, { text: 'Start with a couple of lighter warm-up sets.' },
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
    const reopenedContextMessages = mockAppendedMessages.filter((msg) =>
      msg.startsWith('Previous conversation for context')
    )
    expect(reopenedContextMessages).toHaveLength(1)
    expect(reopenedContextMessages[0]).toContain('How long should I rest between heavy squat sets?')
  } finally {
    if (tree) await act(async () => tree.unmount())
    mockAppendedMessages = undefined
    sql.close()
  }
})

test('Coach answers catalog technique questions directly without calling the model', async () => {
  const sql = new DatabaseSync(':memory:')
  sql.exec('CREATE TABLE coach_conversations(id TEXT PRIMARY KEY, updated_at TEXT, items_json TEXT)')
  mockDb = {
    getFirstAsync: async (query, ...params) => sql.prepare(query).get(...params) ?? null,
    getAllAsync: async (query, ...params) => sql.prepare(query).all(...params),
    runAsync: async (query, ...params) => sql.prepare(query).run(...params),
  }
  mockModelEvents = []
  mockOutputs = []
  let tree
  try {
    await act(async () => { tree = create(React.createElement(CoachScreen)); await flush() })
    await sendMessage(tree, 'When lowering on an RDL, where should my hips go?')
    expect(JSON.stringify(tree.toJSON())).toContain('push your hips back as you lower')
    expect(mockModelEvents.filter(([event]) => event === 'generate')).toHaveLength(0)
  } finally {
    if (tree) await act(async () => tree.unmount())
    mockModelEvents = undefined
    sql.close()
  }
})
