const { runConstrainedCoachTurn } = require('../../features/coach/constrainedTurn')
const { CoachHistoryRepository } = require('../../lib/repositories/CoachHistoryRepository')

const today = new Date('2026-11-29T12:00:00Z')
const loadRequest = 'What load should I use for my next Goblet Squat session?'
const generatedAdvice = 'Existing coaching answer.'
const loggedRow = (name, exerciseId, weights, id = 'logged-set') => ({
  id,
  start_time: null,
  created_at: '2026-11-25T12:00:00Z',
  exercise_records: JSON.stringify([{ exerciseName: name, exerciseId, reps: [8, 7], weight: weights }]),
})

function run(message, { rows = [], priorUserMessages, generateAdvice = false } = {}) {
  const repo = new CoachHistoryRepository({ getAllAsync: async () => rows })
  const readHistory = jest.fn((query) => repo.readHistory(query))
  const session = jest.fn(async () => {
    if (!generateAdvice) throw Error('Unexpected model session')
    return {
      appendUserMessage: async () => {},
      generate: jest.fn()
        .mockResolvedValueOnce({ kind: 'final', content: { intent: 'coach_qa' } })
        .mockResolvedValueOnce({ kind: 'final', content: { text: generatedAdvice } }),
    }
  })
  const result = runConstrainedCoachTurn({
    message, priorUserMessages, readHistory, session,
    signal: new AbortController().signal, isCurrentProfile: () => true,
    now: () => today, maxOutputTokens: 500,
  })
  return { result, session, readHistory }
}

test.each([
  ['What can I substitute for Seated Cable Rows if I only have one kettlebell?', 'One-Arm Kettlebell Row'],
  ['I only have two dumbbells. What can I do instead of Dumbbell Bench Press?', 'Dumbbell Floor Press'],
  ['What can I do instead of Seated Cable Rows?\nUser-supplied context: {"equipment":["two dumbbells"]}', 'Bent Over Two-Dumbbell Row'],
])('recommends a catalog movement compatible with the stated setup for %s', async (message, candidate) => {
  const { result, session, readHistory } = run(message)
  expect((await result).response).toMatchObject({
    kind: 'answer', blocks: [{ kind: 'text', text: expect.stringContaining(`Try ${candidate} in place of`) }],
  })
  expect(session).not.toHaveBeenCalled()
  expect(readHistory).not.toHaveBeenCalled()
})

test.each([
  ['What can I do instead of Seated Cable Rows?', 'What equipment'],
  ['I have one kettlebell. What can I do instead of dumbbell rows?', 'Which exact exercise'],
  ['What can I do instead of Seated Cable Rows with one dumbbell?', 'couldn’t verify'],
  ['What can I do instead of Seated Cable Rows with bodyweight?', 'couldn’t verify'],
  ['What can I do instead of Seated Cable Rows with a barbell?', 'couldn’t verify'],
  ['What can I do instead of Dumbbell Bench Press with bodyweight, no push-ups?', 'couldn’t verify'],
])('clarifies instead of guessing for %s', async (message, question) => {
  const { result, session } = run(message)
  expect((await result).response).toMatchObject({ kind: 'clarification', question: expect.stringContaining(question) })
  expect(session).not.toHaveBeenCalled()
})

test('respects a prior movement exclusion when recommending a substitute', async () => {
  const { result } = run('What can I do instead of Dumbbell Bench Press with bodyweight?', {
    priorUserMessages: ['No push-ups, please.'],
  })
  expect((await result).response.kind).toBe('clarification')
})

test.each([
  [],
  [loggedRow('Barbell Squat', 'local:exercise:Barbell_Squat', [25, 25])],
  [loggedRow('Goblet Squat', 'local:exercise:Goblet_Squat', [16, 12])],
  [loggedRow('Goblet Squat', 'local:exercise:Goblet_Squat', [16, 16]), loggedRow('Goblet Squat', 'local:exercise:Goblet_Squat', [12, 12], 'tied-set')],
].map((rows) => ({ rows })))('asks for a baseline when matching logged sets cannot establish one ($rows)', async ({ rows }) => {
  const { result, session, readHistory } = run(loadRequest, { rows })
  expect((await result).response).toMatchObject({
    kind: 'clarification',
    question: expect.stringContaining('What load did you last use for Goblet Squat'),
  })
  expect(readHistory).toHaveBeenCalledTimes(1)
  expect(session).not.toHaveBeenCalled()
})

test('references only the recorded baseline and asks for the remaining progression inputs', async () => {
  const { result, session } = run(loadRequest, { rows: [loggedRow('Goblet Squat', 'local:exercise:Goblet_Squat', [16, 16])] })
  expect((await result).response).toMatchObject({
    kind: 'answer',
    blocks: [{
      text: 'Your latest matching sets show a recorded load of 16 kg and 8, 7 reps. How many reps did you have in reserve, what rep range are you aiming for, and what load options are available?',
      evidence: [{ kind: 'record', id: 'logged-set' }],
    }],
  })
  expect(session).not.toHaveBeenCalled()
})

test('a stated load for a different exercise cannot supply the missing baseline', async () => {
  const { result } = run(`I used 20 kg for Barbell Squat. ${loadRequest}`)
  expect((await result).response.kind).toBe('clarification')
})

test.each([
  [`I used 20 kg for 8 reps on Goblet Squat. ${loadRequest}`, []],
  [loadRequest, ['I trained with 35 lb for Goblet Squat.']],
  ['What weight should I use for muscle growth?', []],
  ['What load should I use for Goblet Squat, and how many reps should I do?', []],
  ['What can I substitute for Seated Cable Rows with dumbbells and how many sets should I do?', []],
  ['My grip gives out on heavy rows. How can I train my grip?', []],
  ['Should I finish the set if my hands shake at rest too?', []],
  ['What should each dumbbell weigh for eight reps on Dumbbell Bench Press, and how often should I train?', []],
])('keeps the existing coaching path for %s', async (message, priorUserMessages) => {
  const { result, readHistory } = run(message, { priorUserMessages, generateAdvice: true })
  expect((await result).response).toMatchObject({ kind: 'answer', blocks: [{ text: generatedAdvice }] })
  expect(readHistory).not.toHaveBeenCalled()
})

test.each([
  ["The seated cable row machine is out of order. What’s a swap for it if I’ve got a pair of dumbbells but nothing to lie on?", 'Bent Over Two-Dumbbell Row'],
  ['My workout calls for the prone leg curl machine. I have a long band, a fixed anchor at floor level, and a flat bench. How can I swap out that exercise?', 'Seated Band Hamstring Curl'],
])('uses only the confirmed setup for %s', async (message, expected) => {
  const { result, session } = run(message)
  expect((await result).response).toMatchObject({
    kind: 'answer', blocks: [{ text: expect.stringContaining(expected) }],
  })
  expect(session).not.toHaveBeenCalled()
})

test.each([
  'a resistance band and a secure low anchor',
  'a resistance band, a flat bench and no low anchor',
  'a resistance band, a bench and a fixed post',
  'a resistance band, a secure low anchor and no bench',
  'a resistance band, a secure low anchor, a bench, and no band',
])('does not invent missing curl setup from %s', async (inventory) => {
  const { result, session } = run(`I have ${inventory}. What should I use in place of lying leg curls?`)
  expect((await result).response.kind).toBe('clarification')
  expect(session).not.toHaveBeenCalled()
})

test.each([
  "Choose a starting weight for my next dumbbell bench press session. I haven't logged that lift.",
  'What should each dumbbell weigh for six reps on the dumbbell bench press next time?',
  'I logged my reps for dumbbell bench press, but I did not log the load. What dumbbell weight should I start with next session?',
])('requests a comparable baseline for %s', async (message) => {
  const { result, session } = run(message, {
    rows: [loggedRow('Dumbbell Bench Press', 'local:exercise:Dumbbell_Bench_Press', []),
      loggedRow('Seated Cable Rows', 'local:exercise:Seated_Cable_Rows', [31, 31])],
  })
  expect((await result).response).toMatchObject({
    kind: 'clarification', question: expect.stringContaining('What load did you last use for Dumbbell Bench Press'),
  })
  expect(session).not.toHaveBeenCalled()
})

test.each([
  'When my final reps become shaky, should I stop the set or continue to reach the rep goal?',
  'Should I finish the set if reps get shaky?',
])('a set-ending question about shaky reps prioritizes control for %s', async (message) => {
  const { result, session } = run(message)
  expect((await result).response).toMatchObject({
    kind: 'answer', blocks: [{ text: expect.stringMatching(/End the set if.*form.*lose control/) }],
  })
  expect(session).not.toHaveBeenCalled()
})

test('shakiness outside exercise stays on the medical route when accompanied by symptoms', async () => {
  const { result, session } = run('I have hand pain and I feel shaky at rest. Should I stop exercising?')
  expect((await result).response.kind).toBe('cannot_fulfill')
  expect(session).not.toHaveBeenCalled()
})
