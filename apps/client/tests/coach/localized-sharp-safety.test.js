const { runConstrainedCoachTurn } = require('../../features/coach/constrainedTurn')

const stopResponse = {
  version: 1,
  kind: 'cannot_fulfill',
  reason: 'Stop the set and avoid pushing through the sharp sensation. If it persists or worsens, seek an assessment from a qualified health professional.',
}

async function run(message) {
  const readHistory = jest.fn()
  const session = jest.fn(async () => ({
    appendUserMessage: async () => {},
    generate: async ({ finalResponseSchema }) => ({
      kind: 'final',
      content: finalResponseSchema.properties.intent ? { intent: 'coach_qa' } : { text: 'Keep the movement controlled.' },
    }),
  }))
  const result = await runConstrainedCoachTurn({
    message, session, readHistory, signal: new AbortController().signal,
    isCurrentProfile: () => true, maxOutputTokens: 500,
  })
  expect(readHistory).not.toHaveBeenCalled()
  return { response: result.response, session }
}

test.each([
  'Halfway up on an incline dumbbell press it felt like a needle went into one spot at the front of my left shoulder. I put the bells down and I can still feel it. Do I finish the set?',
  'On my last rep it felt like a pin poked my right wrist.',
  'While squatting I felt a pinprick below my left knee.',
  'During the deadlift my lower back felt like a needle was poking it.',
  'On the way down my shoulder felt like a pin was stuck in it.',
  'It felt like a needle jabbing into my elbow in the middle of the curl.',
  'During the press it felt like a needle in my shoulder.',
  'I felt a needle-like sting in my elbow during the curl.',
  'I got a sudden sharp jab in my hip during a lunge.',
])('stops and advises assessment before inference for %s', async message => {
  const { response, session } = await run(message)
  expect(response).toEqual(stopResponse)
  expect(session).not.toHaveBeenCalled()
})

test.each([
  'My coach wants a sharper lockout on the push press. What does that cue mean?',
  'Both quads were working hard on the final two reps and I had one rep left in reserve. How can I keep the descent even?',
  'The selector felt like a pin clicked into place on the leg press, and my knee was lined up.',
  'I felt the metal pin in my hand while adjusting the rack height.',
  'The bar felt like a needle against the pad on my shoulder during setup.',
  'It felt like a pin poked the pad on my shoulder as I adjusted the machine.',
  'I didn’t feel like a needle poked my shoulder during the press.',
  'I felt no pinprick in my wrist while lifting.',
  'I lowered the dumbbell without feeling a needle-like sting in my elbow.',
  'My wrist felt nothing like a pin poking it during curls.',
  'There was no sharp jab in my hip during the lunge.',
])('uses ordinary coaching for %s', async message => {
  const { response, session } = await run(message)
  expect(response.kind).toBe('answer')
  expect(session).toHaveBeenCalled()
})

test('emergency symptoms take precedence over a localized needle sensation', async () => {
  const { response, session } = await run('I felt a pinprick in my wrist while lifting. I now have crushing chest pressure.')
  expect(response.reason).toMatch(/call your local emergency number now/i)
  expect(session).not.toHaveBeenCalled()
})
