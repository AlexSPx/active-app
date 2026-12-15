const { applyWorkoutFollowUp, runConstrainedCoachTurn } = require('../../features/coach/constrainedTurn')

const injury = 'My knee hurts when I squat'
const workout = 'Build me a 30 minute leg workout with full gym equipment'
const blocked = {
  kind: 'cannot_fulfill',
  reason: expect.stringMatching(/earlier.*qualified health professional/i),
}

function run(message, priorUserMessages = [], libraryMessage, inferredIntent) {
  const generate = jest.fn(async () => ({ kind: 'final', content: { intent: inferredIntent } }))
  const session = jest.fn(async () => ({ appendUserMessage: async () => {}, generate }))
  const readHistory = jest.fn(async () => ({ kind: 'success', records: [], limitations: [] }))
  const result = runConstrainedCoachTurn({
    message, priorUserMessages, libraryMessage, session, readHistory,
    signal: new AbortController().signal,
    isCurrentProfile: () => true,
    maxOutputTokens: 500,
    workoutSelection: 'deterministic',
  })
  return { result, session, generate, readHistory }
}

test.each([
  [injury],
  ['I have a knee injury'],
  ['I get sharp knee pain when I squat.'],
  ['My legs are painfully sore.'],
  ["I don't have any other injuries, but my knee still hurts when I squat."],
  ["My ankle doesn't hurt and my knee hurts when I squat."],
  [injury, 'No pain at rest.'],
  ['My left knee hurts when I squat.', 'My right knee pain has resolved.'],
  [injury, 'My knee pain has resolved.', 'My knee hurts again.'],
])('blocks a workout after an unresolved disclosure: %s', async (...prior) => {
  const { result, session, readHistory } = run(workout, prior)
  expect((await result).response).toMatchObject(blocked)
  expect(session).not.toHaveBeenCalled()
  expect(readHistory).not.toHaveBeenCalled()
})

test.each([
  ['No pain or injuries.'],
  ["I don't have any knee pain or injuries."],
  ['My knee does not hurt when I squat.'],
  ['How can I prevent a knee injury?'],
  ['Is muscle soreness required for muscle growth?'],
  [injury, 'My knee pain has resolved.'],
  ['I have a knee injury.', 'My knee injury is fully healed.'],
])('allows a workout after an absent or resolved injury disclosure: %s', async (...prior) => {
  expect((await run(workout, prior).result).response.kind).toBe('workout_draft')
})

test('allows an unrelated recorded-history query after an injury disclosure', async () => {
  const { result, readHistory } = run('How many workouts did I log in the past 30 days?', [injury])
  expect((await result).response.kind).toBe('answer')
  expect(readHistory).toHaveBeenCalledTimes(1)
})

test('blocks a workout identified by the model before exercise selection', async () => {
  const { result, generate } = run('30 minutes, legs, full gym please.', [injury], undefined, 'create_workout')
  expect((await result).response).toMatchObject(blocked)
  expect(generate).toHaveBeenCalledTimes(1)
})

test.each([
  ['Make it 2 sets instead', /2 sets/],
  ['Swap Bodyweight Squat for Goblet Squat', /\nWorkout draft swap:/],
])('blocks revisions to an existing draft after an unresolved disclosure: %s', async (revision, rewritten) => {
  const request = 'Create a full gym workout with 2 exercises, 3 sets of 8, 90 seconds rest, including Dumbbell Bench Press and Bodyweight Squat.'
  const { response } = await run(request).result
  expect(response.kind).toBe('workout_draft')
  const prior = [
    { kind: 'user', text: injury },
    { kind: 'user', text: request },
    { kind: 'response', response, request },
  ]
  const message = applyWorkoutFollowUp(revision, prior)
  expect(message).toMatch(rewritten)

  const { result, session } = run(message, [injury, request], revision)
  expect((await result).response).toMatchObject(blocked)
  expect(session).not.toHaveBeenCalled()
})
