jest.mock('../../lib/sync', () => ({ syncEngine: {} }))

const { runConstrainedCoachTurn, applyWorkoutFollowUp } = require('../../features/coach/constrainedTurn')
const { CoachConversationRepository } = require('../../features/coach/conversations')
const { startingLoadPrompt, confirmStartingLoad, cancelStartingLoad } = require('../../features/coach/startingLoad')
const { CoachHistoryRepository } = require('../../lib/repositories/CoachHistoryRepository')

const exercise = { exerciseId: 'local:exercise:Leg_Press', exerciseName: 'Leg Press', reps: [8, 7], weight: [35, 35] }
const row = (entry, id = 'session-a') => ({
  id, created_at: '2026-11-15T10:00:00Z', start_time: null, exercise_records: JSON.stringify([entry]),
})

function conversation(rows = []) {
  const getAllAsync = jest.fn(async () => rows)
  const repository = new CoachHistoryRepository({ getAllAsync })
  const readHistory = jest.fn(query => repository.readHistory(query))
  const session = jest.fn(async () => ({
    appendUserMessage: async () => {},
    generate: async () => ({ kind: 'final', content: { intent: 'create_workout' } }),
  }))
  const extract = jest.fn()
  return {
    getAllAsync, readHistory, session, extract,
    async turn(message, previousStartingLoad, options = {}) {
      const result = await runConstrainedCoachTurn({
        message: applyWorkoutFollowUp(message, previousStartingLoad ? [{ kind: 'response', response: previousStartingLoad }] : []),
        libraryMessage: message, previousStartingLoad,
        readHistory, session, progression: { extract },
        signal: new AbortController().signal, isCurrentProfile: () => true, maxOutputTokens: 500,
        now: () => new Date('2026-11-29T10:00:00Z'),
        workoutSelection: 'deterministic',
        ...options,
      })
      expect(result.kind).toBe('response')
      return result.response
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
  expect(chat.session).not.toHaveBeenCalled()
  expect(chat.extract).not.toHaveBeenCalled()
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
  expect(chat.session).not.toHaveBeenCalled()
  expect(chat.extract).not.toHaveBeenCalled()
})

test('cancels and allows explicit restart; safety and other Coach routes take over a pending flow', async () => {
  const chat = conversation()
  const selected = await select(chat)
  const cancelled = await chat.turn(cancelStartingLoad, selected)
  expect(cancelled.blocks[0].text).toMatch(/cancelled/)
  expect(await chat.turn(startingLoadPrompt)).toMatchObject({ selection: { kind: 'pick_lift' } })
  expect(await chat.turn('My knee felt a sharp stab during step-ups. My chest is tight.', selected))
    .toMatchObject({ kind: 'cannot_fulfill', reason: expect.stringMatching(/emergency number/) })
  expect(chat.readHistory).not.toHaveBeenCalled()
  expect(chat.session).not.toHaveBeenCalled()
  expect(await chat.turn('Create a bodyweight workout with 3 exercises, 2 sets of 8 reps each', selected))
    .toMatchObject({ kind: 'workout_draft' })
  await chat.turn('How many sessions did I log in the past 30 days?', selected)
  expect(chat.readHistory).toHaveBeenCalledTimes(1)
})

test('a bare lift name outside the flow reaches regular Coach routing', async () => {
  const chat = conversation()
  await chat.turn('Leg Press')
  expect(chat.session).toHaveBeenCalled()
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
