jest.mock('../../lib/sync', () => ({
  syncEngine: {
    withIdRemapLock: async (fn) => fn(),
  },
}))

const { DatabaseSync } = require('node:sqlite')
const { CoachConversationRepository } = require('../../../../coach/src/conversations')

function createTestDb() {
  const sql = new DatabaseSync(':memory:')
  sql.exec('CREATE TABLE coach_conversations (id TEXT PRIMARY KEY, updated_at TEXT, items_json TEXT)')
  sql.exec('CREATE TABLE coach_draft_saves (revision TEXT PRIMARY KEY, draft_json TEXT)')
  const db = {
    runAsync: async (query, ...args) => sql.prepare(query).run(...args),
    getFirstAsync: async (query, ...args) => sql.prepare(query).get(...args) ?? null,
    getAllAsync: async (query, ...args) => sql.prepare(query).all(...args),
    withTransactionAsync: async (fn) => fn(),
  }
  return { sql, db }
}

test('corrupt or schema-invalid rows never crash list, load, loadDraft, loadScrollOffset, or delete', async () => {
  const { sql, db } = createTestDb()
  try {
    const repo = new CoachConversationRepository(db)
    await repo.save('good', [{ kind: 'user', text: 'Plan a push day' }], 'my draft', 120)
    await db.runAsync(
      'INSERT INTO coach_conversations (id, updated_at, items_json) VALUES (?, ?, ?)',
      'corrupt-json',
      '2026-12-15T12:00:00.000Z',
      '{not-valid-json'
    )
    await db.runAsync(
      'INSERT INTO coach_conversations (id, updated_at, items_json) VALUES (?, ?, ?)',
      'corrupt-schema',
      '2026-12-15T11:00:00.000Z',
      JSON.stringify({ items: [{ kind: 'unknown_kind', bad: true }], draft: 'stale', scrollOffset: 50 })
    )

    const listed = await repo.list()
    expect(listed.map((row) => row.id)).toEqual(['good'])

    expect(await repo.load('good')).toEqual([{ kind: 'user', text: 'Plan a push day' }])
    expect(await repo.load('corrupt-json')).toBeNull()
    expect(await repo.load('corrupt-schema')).toBeNull()

    expect(await repo.loadDraft('good')).toBe('my draft')
    expect(await repo.loadDraft('corrupt-json')).toBe('')
    expect(await repo.loadScrollOffset('good')).toBe(120)
    expect(await repo.loadScrollOffset('corrupt-json')).toBe(0)

    await repo.delete('corrupt-json')
    expect(
      await db.getFirstAsync('SELECT id FROM coach_conversations WHERE id = ?', 'corrupt-json')
    ).toBeNull()
  } finally {
    sql.close()
  }
})

test('save sanitizes non-finite and negative scroll offsets', async () => {
  const { sql, db } = createTestDb()
  try {
    const repo = new CoachConversationRepository(db)
    await repo.save('neg', [{ kind: 'user', text: 'Hi' }], '', -42)
    await repo.save('nan', [{ kind: 'user', text: 'Hi' }], '', Number.NaN)
    expect(await repo.loadScrollOffset('neg')).toBe(0)
    expect(await repo.loadScrollOffset('nan')).toBe(0)
  } finally {
    sql.close()
  }
})
