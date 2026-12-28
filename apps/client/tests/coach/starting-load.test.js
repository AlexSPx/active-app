jest.mock('../../lib/sync', () => ({ syncEngine: {} }))

const { CoachConversationRepository } = require('../../../../coach/src/conversations')
const { runStartingLoad, startingLoadPrompt, confirmStartingLoad, cancelStartingLoad } = require('../../../../coach/src/startingLoad')
const { CoachHistoryRepository } = require('../../lib/repositories/CoachHistoryRepository')

const exercise = { exerciseId: 'local:exercise:Leg_Press', exerciseName: 'Leg Press', reps: [8, 7], weight: [35, 35] }
const row = (entry, id = 'session-a') => ({
  id, created_at: '2026-11-15T10:00:00Z', start_time: null, exercise_records: JSON.stringify([entry]),
})

function conversation(rows = []) {
  const getAllAsync = jest.fn(async () => rows)
  const repository = new CoachHistoryRepository({ getAllAsync })
  const readHistory = jest.fn(query => repository.readHistory(query))
  return {
    getAllAsync, readHistory,
    async turn(message, previousStartingLoad) {
      return runStartingLoad({
        message,
        previous: previousStartingLoad,
        readHistory,
        now: new Date('2026-11-29T10:00:00Z'),
      })
    },
  }
}

async function select(chat) {
  const start = await chat.turn(startingLoadPrompt)
  expect(start).toMatchObject({ kind: 'starting_load', selection: { kind: 'pick_lift' } })
  const ambiguous = await chat.turn('Lift: bench press', start)
  expect(ambiguous).toMatchObject({ kind: 'starting_load', selection: { kind: 'pick_lift' } })
  const noSelection = await chat.turn(confirmStartingLoad, ambiguous)
  expect(noSelection.selection.kind).toBe('pick_lift')
  const selected = await chat.turn('Leg Press', noSelection)
  expect(selected).toMatchObject({
    kind: 'starting_load', question: expect.stringContaining('Leg Press'),
    selection: { kind: 'confirm_lift', catalogId: exercise.exerciseId },
  })
  expect(chat.readHistory).not.toHaveBeenCalled()
  expect(chat.getAllAsync).not.toHaveBeenCalled()
  return selected
}

test('confirms a persisted exact selection and cites only its valid sets', async () => {
  const chat = conversation([row(exercise), row({ ...exercise, exerciseId: 'other', exerciseName: 'Squat', weight: [130, 130] }, 'wrong')])
  const selected = await select(chat)
  const db = { runAsync: jest.fn(), getFirstAsync: jest.fn() }
  const store = new CoachConversationRepository(db)
  await store.save('chat', [{ kind: 'response', response: selected, reviewId: 'review', details: { names: new Map(), evidence: new Map(), metrics: new Map() } }])
  db.getFirstAsync.mockResolvedValue({ items_json: db.runAsync.mock.calls[0][3] })
  const [loaded] = await new CoachConversationRepository(db).load('chat')
  const answer = await chat.turn(confirmStartingLoad, loaded.response)
  expect(chat.readHistory).toHaveBeenCalledTimes(1)
  expect(chat.getAllAsync).toHaveBeenCalledTimes(1)
  expect(answer.blocks[0]).toMatchObject({ text: expect.stringContaining('35 kg for 8, 7 reps'), evidence: [{ kind: 'record', id: 'session-a' }] })
  expect(answer.blocks[1].text).toMatch(/target reps.*3 clean reps left/)
  expect(JSON.stringify(answer)).not.toMatch(/130|wrong/)
})

test.each([
  ['missing', []],
  ['wrong lift', [row({ ...exercise, exerciseId: 'other', exerciseName: 'Squat' })]],
  ['right name, wrong ID', [row({ ...exercise, exerciseId: 'other' })]],
  ['right ID, wrong name', [row({ ...exercise, exerciseName: 'Squat' })]],
  ['no ID', [row({ ...exercise, exerciseId: '' })]],
  ['no weight', [row({ ...exercise, weight: [] })]],
  ['zero weight', [row({ ...exercise, weight: [0, 0] })]],
  ['negative weight', [row({ ...exercise, weight: [-2, -2] })]],
  ['invalid reps', [row({ ...exercise, reps: [8, 0] })]],
  ['mixed loads', [row({ ...exercise, weight: [35, 40] })]],
  ['tied latest sessions', [row(exercise), row(exercise, 'session-b')]],
])('gives a controlled trial with no numeric load for %s', async (_, rows) => {
  const chat = conversation(rows)
  const answer = await chat.turn(confirmStartingLoad, await select(chat))
  expect(answer.blocks.map(block => block.text).join(' ')).toMatch(/no usable recent weight.*5 slow, controlled warm-up reps/)
  expect(answer.blocks.every(block => !block.evidence.length)).toBe(true)
})

test('cancels and allows explicit restart; non-lift messages yield back to regular Coach routing', async () => {
  const chat = conversation()
  const selected = await select(chat)
  const cancelled = await chat.turn(cancelStartingLoad, selected)
  expect(cancelled.blocks[0].text).toMatch(/cancelled/)
  expect(await chat.turn(startingLoadPrompt)).toMatchObject({ selection: { kind: 'pick_lift' } })
  expect(await chat.turn('Create a bodyweight workout with 3 exercises, 2 sets of 8 reps each', selected)).toBeUndefined()
  expect(await chat.turn('How many sessions did I log in the past 30 days?', selected)).toBeUndefined()
  expect(chat.readHistory).not.toHaveBeenCalled()
})

test('a bare lift name outside the flow yields back to regular Coach routing', async () => {
  const chat = conversation()
  expect(await chat.turn('Leg Press')).toBeUndefined()
  expect(chat.readHistory).not.toHaveBeenCalled()
})

test('an exact catalog name still works when it is also an alias for a different lift', async () => {
  const { exerciseCatalog } = require('../../lib/exercises/catalog')
  const selectedExercise = exerciseCatalog.find(entry => entry.name === 'Seated Dumbbell Press')
  const chat = conversation([row({ ...exercise, exerciseId: selectedExercise.id, exerciseName: selectedExercise.name })])
  const start = await chat.turn(startingLoadPrompt)
  const selection = await chat.turn(selectedExercise.name, start)
  expect(chat.readHistory).not.toHaveBeenCalled()
  const answer = await chat.turn(confirmStartingLoad, selection)
  expect(answer.blocks[0]).toMatchObject({
    text: expect.stringContaining('Recorded for Seated Dumbbell Press: 35 kg'),
    evidence: [{ kind: 'record', id: 'session-a' }],
  })
})

test('resolves an unambiguous alias to the confirmation step without skipping confirmation', async () => {
  const chat = conversation()
  const start = await chat.turn(startingLoadPrompt)
  const selection = await chat.turn('barbell row', start)
  expect(selection).toMatchObject({
    kind: 'starting_load',
    question: expect.stringContaining('Bent Over Barbell Row'),
    selection: { kind: 'confirm_lift', catalogId: 'local:exercise:Bent_Over_Barbell_Row' },
  })
  expect(chat.readHistory).not.toHaveBeenCalled()
})
