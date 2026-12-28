const { runCoachV2Turn } = require('../../../../coach/src/v2/coachLoop')
const { createInitialCoachState } = require('../../../../coach/src/v2/stateReducer')
const {
  resolveHistoryExercise,
  parseHistoryRequest,
  historyExerciseFilter,
} = require('../../../../coach/src/historyQuery')

const record = (id, date, exercises = []) => ({ id, timestamp: Date.parse(date), exercises })
const splitSquat = { exerciseId: 'split', name: 'Split Squat', repetitions: [8], weightsKg: [20], durationSeconds: null }
const readRecords = (...records) => jest.fn(async () => ({
  kind: 'success',
  records,
  limitations: ['History may be incomplete.'],
}))

test('resolves exact normalized aliases and rejects unknown variations', () => {
  expect(resolveHistoryExercise('FOREARM-plank').kind).toBe('match')
  expect(resolveHistoryExercise('plank invented variation').kind).toBe('unknown')
})

test('parses history measures, relative intervals, and exercise scopes', () => {
  expect(parseHistoryRequest('How many training sessions did I log in the past 30 days?')).toMatchObject({
    measure: 'sessions',
    days: 30,
    scope: { kind: 'general' },
  })
  expect(parseHistoryRequest('What is my total lifted weight in the past 30 days?')).toMatchObject({
    measure: 'volume',
    days: 30,
    scope: { kind: 'general' },
  })
  expect(parseHistoryRequest('How many Split Squat sessions have I logged in the past 30 days?')).toMatchObject({
    measure: 'sessions',
    days: 30,
    scope: { kind: 'named', exercise: 'Split Squat' },
  })
})

test('matches catalog and custom exercises via historyExerciseFilter', () => {
  const filter = historyExerciseFilter('Pull-ups')
  expect(filter.match({ exerciseId: 'local:exercise:Pullups', name: 'Pullups' })).toBe('match')
  expect(filter.match({ exerciseId: 'other', name: 'Squat' })).toBeNull()
})

test('Coach V2 history lookup reads bounded history and narrates observations', async () => {
  const readHistory = readRecords(record('r', '2026-11-20T09:00:00Z', [splitSquat]))
  const narrate = jest.fn(async ({ observations }) => observations[0])
  const result = await runCoachV2Turn({
    message: 'How many workouts in the last 30 days?',
    state: createInitialCoachState(),
    history: [],
    brain: {
      act: async () => ({ action: 'lookup', tool: 'history', query: 'workouts in the last 30 days' }),
      narrate,
    },
    readHistory,
    signal: new AbortController().signal,
    isCurrentProfile: () => true,
    now: () => new Date('2026-11-23T20:00:00Z'),
  })
  expect(result.kind).toBe('response')
  expect(readHistory).toHaveBeenCalledTimes(1)
  expect(readHistory.mock.calls[0][0].interval).toEqual({
    start: '2026-10-24T20:00:00.000Z',
    end: '2026-11-23T20:00:00.000Z',
  })
  expect(result.response.blocks[0].text).toContain('1 sessions')
  expect(result.response.blocks[0].text).toContain('160 kg')
})

test.each(['cancelled', 'stale_profile'])('discards a pending V2 history lookup when %s', async (code) => {
  const controller = new AbortController()
  let current = true
  const read = readRecords(record('r', '2026-01-01', [splitSquat]))
  const readHistory = async (args) => {
    const result = await read(args)
    if (code === 'cancelled') controller.abort()
    else current = false
    return result
  }
  const result = await runCoachV2Turn({
    message: 'What was my latest workout?',
    state: createInitialCoachState(),
    history: [],
    brain: {
      act: async () => ({ action: 'lookup', tool: 'history', query: 'latest workout' }),
      narrate: async () => 'Latest workout.',
    },
    readHistory,
    signal: controller.signal,
    isCurrentProfile: () => current,
  })
  expect(result).toMatchObject({ kind: 'failure', code })
})
