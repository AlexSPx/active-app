jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
)
jest.mock('expo-constants', () => ({
  expoConfig: {
    version: '2.2.1',
    extra: {
      coachReportFirebaseProjectId: 'activeaicoach-61fbf',
    },
  },
}))

const AsyncStorage = require('@react-native-async-storage/async-storage')
const Constants = require('expo-constants')
const { DatabaseSync } = require('node:sqlite')
const {
  COACH_NOTICE_ACCEPTED_KEY,
  markCoachNoticeAccepted,
  readCoachNoticeAccepted,
} = require('../../../../coach/src/noticeAcceptance')
const {
  COACH_REPORT_LIMITS,
  CoachReportDraftRepository,
  buildCoachReportPayload,
  buildFirestoreReportDocument,
  firestoreCoachReportEndpoint,
  formatCoachConversationForReport,
  formatCoachResponseForReport,
  getCoachReportProjectId,
  isCoachReportingEnabled,
  submitCoachReport,
} = require('../../../../coach/src/reporting')

function createDraftDb() {
  const sql = new DatabaseSync(':memory:')
  sql.exec(
    'CREATE TABLE coach_report_drafts (id TEXT PRIMARY KEY, created_at TEXT NOT NULL, payload_json TEXT NOT NULL)'
  )
  return {
    sql,
    db: {
      getAllAsync: async (query, ...params) => sql.prepare(query).all(...params),
      runAsync: async (query, ...params) => {
        sql.prepare(query).run(...params)
      },
    },
  }
}

afterEach(() => {
  Constants.expoConfig = {
    version: '2.2.1',
    extra: {
      coachReportFirebaseProjectId: 'activeaicoach-61fbf',
    },
  }
})

test('reads project ID from expo config and disables reporting when empty or invalid', () => {
  expect(getCoachReportProjectId()).toBe('activeaicoach-61fbf')
  expect(isCoachReportingEnabled()).toBe(true)

  for (const value of ['', '   ', 'bad/id', 'UPPER_CASE', null, undefined]) {
    Constants.expoConfig = { version: '2.2.1', extra: { coachReportFirebaseProjectId: value } }
    expect(getCoachReportProjectId()).toBeNull()
    expect(isCoachReportingEnabled()).toBe(false)
  }
})

test('formats coach responses into readable excerpts and respects omit toggle and length caps', () => {
  const answerText = formatCoachResponseForReport({
    version: 1,
    kind: 'answer',
    blocks: [
      { kind: 'text', text: 'Rest 2 minutes between heavy sets.', evidence: [] },
      { kind: 'metric', metricId: 'm1' },
    ],
    limitations: ['Based on general guidance.'],
  })
  expect(answerText).toContain('Rest 2 minutes between heavy sets.')
  expect(answerText).toContain('Limitations: Based on general guidance.')

  const workoutText = formatCoachResponseForReport(
    {
      version: 1,
      kind: 'workout_draft',
      coachMessage: 'Here is a push workout.',
      assumptions: ['Dumbbells available'],
      workout: {
        ref: 'w1',
        title: 'Push Day',
        exercises: [
          {
            catalogId: 'ex-bench',
            sets: [{ kind: 'strength', repetitions: 8, load: { kind: 'bodyweight' } }],
          },
        ],
      },
    },
    (id) => (id === 'ex-bench' ? 'Bench Press' : id)
  )
  expect(workoutText).toContain('Push Day')
  expect(workoutText).toContain('Bench Press (1 sets)')

  const omitted = buildCoachReportPayload({
    reason: 'unsafe',
    note: 'x'.repeat(COACH_REPORT_LIMITS.note + 200),
    responseExcerpt: 'Sensitive content',
    includeResponse: false,
    createdAt: '2026-12-16T20:00:00.000Z',
  })
  expect(omitted.responseExcerpt).toBe('')
  expect(omitted.note.length).toBe(COACH_REPORT_LIMITS.note)

  const doc = buildFirestoreReportDocument(omitted)
  expect(Object.keys(doc.fields).sort()).toEqual([
    'appVersion',
    'createdAt',
    'modelId',
    'note',
    'platform',
    'reason',
    'responseExcerpt',
  ])
})

test('submits Firestore REST document and categorizes network, rejection, and unconfigured errors', async () => {
  const payload = buildCoachReportPayload({
    reason: 'offensive',
    note: 'Rude phrasing',
    responseExcerpt: 'Example reply',
    includeResponse: true,
    createdAt: '2026-12-16T20:00:00.000Z',
  })

  const calls = []
  const okFetch = async (url, init) => {
    calls.push({ url, init })
    return { ok: true, status: 200 }
  }
  const okResult = await submitCoachReport(payload, { fetchImpl: okFetch })
  expect(okResult).toEqual({ ok: true })
  expect(calls).toHaveLength(1)
  expect(calls[0].url).toBe(firestoreCoachReportEndpoint('activeaicoach-61fbf'))
  expect(calls[0].init.method).toBe('POST')
  expect(JSON.parse(calls[0].init.body)).toEqual(buildFirestoreReportDocument(payload))

  const offlineResult = await submitCoachReport(payload, {
    fetchImpl: async () => {
      throw new Error('Network request failed')
    },
  })
  expect(offlineResult.ok).toBe(false)
  expect(offlineResult.kind).toBe('network')

  const rejectedResult = await submitCoachReport(payload, {
    fetchImpl: async () => ({ ok: false, status: 403 }),
  })
  expect(rejectedResult.ok).toBe(false)
  expect(rejectedResult.kind).toBe('rejected')
  expect(rejectedResult.status).toBe(403)

  const unconfigured = await submitCoachReport(payload, { projectId: null })
  expect(unconfigured.ok).toBe(false)
  expect(unconfigured.kind).toBe('unconfigured')
})

test('stores, lists, updates, deletes, and ignores corrupt local report drafts', async () => {
  const { sql, db } = createDraftDb()
  const repo = new CoachReportDraftRepository(db)

  const payload = buildCoachReportPayload({
    reason: 'inaccurate',
    note: 'Wrong weight recommendation',
    responseExcerpt: 'Try 200 kg',
    includeResponse: true,
    createdAt: '2026-12-16T20:05:00.000Z',
  })

  await repo.save({ id: 'draft-1', createdAt: payload.createdAt, payload })
  sql.prepare('INSERT INTO coach_report_drafts (id, created_at, payload_json) VALUES (?, ?, ?)').run(
    'corrupt',
    '2026-12-16T20:00:00.000Z',
    '{not-json'
  )

  const listed = await repo.list()
  expect(listed).toHaveLength(1)
  expect(listed[0].id).toBe('draft-1')
  expect(listed[0].payload.reason).toBe('inaccurate')

  await repo.delete('draft-1')
  expect(await repo.list()).toHaveLength(0)
})

test('formats full conversation transcript and keeps newest messages within Firestore excerpt limit', () => {
  const details = { metrics: new Map(), names: new Map(), evidence: new Map() }
  const items = [
    { kind: 'user', text: 'Build me a beginner push workout' },
    {
      kind: 'response',
      reviewId: 'r1',
      details,
      response: {
        version: 1,
        kind: 'answer',
        blocks: [{ kind: 'text', text: 'Start with push-ups and dumbbell presses.', evidence: [] }],
        limitations: [],
      },
    },
  ]

  const shortTranscript = formatCoachConversationForReport(items)
  expect(shortTranscript).toBe(
    'You:\nBuild me a beginner push workout\n\nCoach:\nStart with push-ups and dumbbell presses.'
  )

  const longItems = [
    { kind: 'user', text: 'OLD_PROMPT ' + 'a'.repeat(3000) },
    {
      kind: 'response',
      reviewId: 'r-old',
      details,
      response: {
        version: 1,
        kind: 'answer',
        blocks: [{ kind: 'text', text: 'OLD_REPLY ' + 'b'.repeat(2000), evidence: [] }],
        limitations: [],
      },
    },
    { kind: 'user', text: 'LATEST_PROMPT' },
    {
      kind: 'response',
      reviewId: 'r-new',
      details,
      response: {
        version: 1,
        kind: 'answer',
        blocks: [{ kind: 'text', text: 'LATEST_REPLY', evidence: [] }],
        limitations: [],
      },
    },
  ]

  const truncated = formatCoachConversationForReport(longItems)
  expect(truncated.length).toBeLessThanOrEqual(COACH_REPORT_LIMITS.responseExcerpt)
  expect(truncated.startsWith('[Earlier messages omitted]')).toBe(true)
  expect(truncated).toContain('LATEST_PROMPT')
  expect(truncated).toContain('LATEST_REPLY')
  expect(truncated).not.toContain('OLD_PROMPT')
})

test('persists AI Coach accept gate state in AsyncStorage', async () => {
  await AsyncStorage.clear()
  expect(await readCoachNoticeAccepted()).toBe(false)
  await markCoachNoticeAccepted()
  expect(await AsyncStorage.getItem(COACH_NOTICE_ACCEPTED_KEY)).toBe('1')
  expect(await readCoachNoticeAccepted()).toBe(true)
})
