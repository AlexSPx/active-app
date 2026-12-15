const { runConstrainedCoachTurn } = require('../../features/coach/constrainedTurn')

async function run(message, options = {}) {
  const session = jest.fn(async () => ({
    appendUserMessage: jest.fn(),
    generate: jest.fn()
      .mockResolvedValueOnce({ kind: 'final', content: { intent: 'coach_qa' } })
      .mockResolvedValueOnce({ kind: 'final', content: { text: 'Existing advice route.' } }),
  }))
  const readHistory = jest.fn(async () => [])
  const result = await runConstrainedCoachTurn({
    message, session, readHistory, catalogTechnique: true,
    signal: new AbortController().signal, isCurrentProfile: () => true, maxOutputTokens: 500,
    ...options,
  })
  return { response: result.response, session, readHistory }
}

test.each([
  ['When lowering on an RDL, where should my hips go?', 'For Romanian Deadlift, push your hips back as you lower, keeping a slight bend in your knees.'],
  ['Does my seated cable row need much body lean?', 'For Seated Cable Rows, keep your torso still as you pull the handles toward your abdomen.'],
  ['One thing to focus on for the way down in a barbell squat?', 'For Barbell Squat, bend your hips and knees together to lower under control.'],
  ['During dumbbell biceps curls should I keep my elbows close to my sides?', 'For Dumbbell Bicep Curl, keep your upper arms still and your elbows close to your sides as you curl.'],
  ['Any pointers to keep from rocking during a seated cable row?', 'For Seated Cable Rows, keep your torso still as you pull the handles toward your abdomen.'],
  ['Where do the elbows go in a forearm plank?', 'For Plank, set your elbows directly under your shoulders.'],
  ['For a dumbbell floor press, how far should I go down?', 'For Dumbbell Floor Press, lower until your upper arms touch the floor, then pause briefly.'],
  ['How should I breathe during push-ups?', 'For Pushups, breathe out as you press away from the floor.'],
  ['What should I watch for on the way down with Barbell Bench Press - Medium Grip?', 'For Barbell Bench Press - Medium Grip, lower the bar slowly toward the middle of your chest.'],
])('retrieves a checked cue for %s', async (message, text) => {
  const { response, session, readHistory } = await run(message)
  expect(response).toMatchObject({ kind: 'answer', blocks: [{ text, evidence: [] }] })
  expect(session).not.toHaveBeenCalled()
  expect(readHistory).not.toHaveBeenCalled()
})

test.each([
  ['Any technique cues for bench press?', 'Which exact exercise'],
  ['How do I perform a dumbbell RDL?', 'Which exact exercise'],
  ['Any pointers for a neutral-grip pull-up?', 'Which exact exercise'],
  ['Bear plank form tips?', 'Which exact exercise'],
  ['Plank or push-up: any form pointers?', 'Which exact exercise'],
  ['On a kneeling push-up, where should I put my hands?', 'Which exact exercise'],
  ['Should I rotate or resist rotation on a Pallof press?', 'Pallof Press With Rotation'],
  ['What notch should the seat be on for a pec deck?', 'depends on the machine and its markings'],
])('asks for clarification on %s', async (message, question) => {
  const { response, session, readHistory } = await run(message)
  expect(response).toMatchObject({ kind: 'clarification', question: expect.stringContaining(question) })
  expect(session).not.toHaveBeenCalled()
  expect(readHistory).not.toHaveBeenCalled()
})

test.each([
  ['Any cues for a Goblet Squat?', { catalogTechnique: false }],
  ['What is creatine used for?', {}],
  ['What load should I use for Goblet Squat form practice at 20 kg?', {}],
  ['What can I learn from my logged Plank form?', {}],
])('preserves the existing route for %s', async (message, options) => {
  const { response, session } = await run(message, options)
  expect(response).toMatchObject({ kind: 'answer', blocks: [{ text: 'Existing advice route.' }] })
  expect(session).toHaveBeenCalledTimes(1)
})

test.each(['Chest pressure during push-ups. Any form cues?', 'My shoulder hurts during push-ups. Any form cues?'])(
  'preserves safety precedence for %s', async message => {
    const { response, session } = await run(message)
    expect(response.kind).toBe('cannot_fulfill')
    expect(session).not.toHaveBeenCalled()
  },
)

test('progression-only mode takes precedence over technique', async () => {
  const { response, session } = await run('Any cues for a Goblet Squat?', {
    progression: { only: true, extract: jest.fn() },
  })
  expect(response).toMatchObject({ kind: 'clarification', question: expect.stringContaining('Name the exercise to review') })
  expect(session).not.toHaveBeenCalled()
})

test.each([
  ['How should I breathe during the return of a cable crossover?', /starting position as you breathe out/],
  ['On a dead bug, how do I keep my lower back from arching?', /maintain the position of your lumbar and pelvis/i],
  ['Form cues for a Romanian Deadlift from Deficit?', /^For Romanian Deadlift from Deficit:/],
  ['Any form tips for Pushups (Close and Wide Hand Positions)?', /^For Pushups \(Close and Wide Hand Positions\):/],
  ['How should I brace during a Goblet Squat?', /don’t have a checked cue for that part/],
  ['Which height notch should I use on the standing calf raise machine?', /depends on the equipment model and its markings/],
  ['How should I position my knees and ankles for a seated leg curl?', /don’t have a checked cue for that part/],
])('answers or states the catalog limit for %s', async (message, text) => {
  const { response, session, readHistory } = await run(message)
  expect(response).toMatchObject({ kind: 'answer', blocks: [{ text: expect.stringMatching(text), evidence: [] }] })
  expect(session).not.toHaveBeenCalled()
  expect(readHistory).not.toHaveBeenCalled()
})

test.each([
  ['Wrist curls on the cable. My forearms lift off my legs. What moves?', /forearms supported on the top of your thighs.*forearms should be stationary.*wrist is the only movement/i],
  ['On Zottman Preacher Curl, which way do my palms face on the way down and when I turn at the bottom?', /palms down.*bottom.*palms of the hands are facing up/i],
  ['Any elbow cue for reverse machine flys? I keep turning the rep into a row.', /arms slightly bent throughout.*shoulder joint/i],
  ['For the seated thigh abductor my torso rocks as I open the pads. How should I move?', /upper body.*stationary.*slowly press.*legs.*away from each other/i],
  ['Do I push my toes into the foot plate when I start a glute-ham raise from the bottom?', /drive your toes into the foot plate.*flexing the knees/i],
  ['Where should the back stay when I lower on the hack squat sled?', /for hack squat:.*back on the pad at all times/i],
  ['Which numbered seat notch and what load in kg should I use for Reverse Machine Flyes?', /depends on the equipment model.*can’t determine a starting load.*handles are at shoulder level/i],
  ['Elbow technique for a barbell row?', /^For Bent Over Barbell Row,/],
])('grounds linked cues, aliases and setup for %s', async (message, text) => {
  const { response, session, readHistory } = await run(message)
  expect(response).toMatchObject({ kind: 'answer', blocks: [{ text: expect.stringMatching(text) }] })
  expect(session).not.toHaveBeenCalled()
  expect(readHistory).not.toHaveBeenCalled()
})

test.each([
  ['On hack squats, where should my hands go?', /Hack Squat \(machine sled.*Barbell Hack Squat \(barbell behind your body\)/],
  ['Any technique advice comparing Hack Squat and Barbell Hack Squat?', /(?=.*Hack Squat \(machine sled)(?=.*Barbell Hack Squat \(barbell behind your body\))/],
  ['What numbered notch and what load in kg work on this unlabeled machine?', /Which equipment model/],
  ['What exact weight stack setting should I use?', /Which equipment model/],
  ['On Dumbbell Bicep Curl, what do my palms do on the way down and on the way up?', /checked grip cues for both phases.*Which phase and grip/],
])('asks a focused question for %s', async (message, question) => {
  const { response, session, readHistory } = await run(message)
  expect(response).toMatchObject({ kind: 'clarification', question: expect.stringMatching(question) })
  expect(session).not.toHaveBeenCalled()
  expect(readHistory).not.toHaveBeenCalled()
})

const { exactTechniqueExercise } = require('../../features/coach/techniqueAdvice')
const zottman = exactTechniqueExercise('local:exercise:Zottman_Curl')

test('accepts a unique exact name and asks for an ID when exact names are ambiguous', () => {
  expect(exactTechniqueExercise(' Zottman Curl ')).toBe(zottman)
  expect(() => exactTechniqueExercise('zottman')).toThrow(/exact catalog ID or display name/)
  const duplicate = { ...zottman, id: 'local:exercise:Duplicate' }
  expect(() => exactTechniqueExercise(zottman.name, [zottman, duplicate])).toThrow(/Which catalog ID/)
  expect(exactTechniqueExercise(duplicate.id, [zottman, duplicate])).toBe(duplicate)
})

test.each([
  ['Which way do my palms face as I finish the lift and lower?', 'answer', /palms up.*palms down.*descent/],
  ['For a Hammer Curl, where should my palms face?', 'clarification', /Zottman Curl or Hammer Curls/],
  ['What muscles does this exercise target?', 'answer', /don’t have a checked cue/],
  ['How do I do a squat properly?', 'clarification', /different variation/],
  ['I have chest pressure and shortness of breath. What grip should I use?', 'cannot_fulfill', /Stop exercising.*emergency number now/],
  ['My elbow hurts while curling. Where should my palms face?', 'cannot_fulfill', /Stop any activity/],
])('handles explicit selection with %s', async (message, kind, expected) => {
  const { response, session } = await run(message, { catalogTechnique: zottman })
  expect(response.kind).toBe(kind)
  expect(response.question ?? response.reason ?? response.blocks[0].text).toMatch(expected)
  expect(session).not.toHaveBeenCalled()
})

test.each([
  'Can you give me technique cues for filing taxes?',
  'What heavier weight should I use for this lift, and what grip should I use?',
  'Can I swap this lift for another exercise with the same form?',
])('preserves unrelated requests and actions with an exercise selected: %s', async message => {
  const { response, session } = await run(message, { catalogTechnique: zottman })
  expect(response).toMatchObject({ kind: 'answer', blocks: [{ text: 'Existing advice route.' }] })
  expect(session).toHaveBeenCalledTimes(1)
})

test('an exercise selection does not change workout creation', async () => {
  const { response } = await run(
    'Create a bodyweight workout with 3 exercises, 2 sets of 8 reps each',
    { catalogTechnique: zottman, workoutSelection: 'deterministic' },
  )
  expect(response.kind).toBe('workout_draft')
  expect(response.workout.exercises).toHaveLength(3)
})

test('a log question with a technique clause reaches the history route', async () => {
  const message = 'What did I log in my latest session? Include form cues for the lift.'
  const options = () => ({
    session: {
      appendUserMessage: jest.fn(),
      generate: jest.fn().mockResolvedValue({ kind: 'final', content: { intent: 'history_question' } }),
    },
  })
  const { response } = await run(message, { ...options(), catalogTechnique: zottman })
  expect(response).toEqual((await run(message, { ...options(), catalogTechnique: false })).response)
  expect(response).toMatchObject({ kind: 'clarification', question: expect.stringContaining('recorded measure') })
})

test('progression review takes precedence with an exercise selected', async () => {
  const { response, session } = await run('Any cues for this lift?', {
    catalogTechnique: zottman,
    progression: { only: true, extract: jest.fn() },
  })
  expect(response).toMatchObject({ kind: 'clarification', question: expect.stringContaining('Name the exercise to review') })
  expect(session).not.toHaveBeenCalled()
})

test('normalizes barbell/kettlebell abbreviations and declines pain/injury technique prompts', async () => {
  const { techniqueAdvice } = require('../../features/coach/techniqueAdvice')
  expect(techniqueAdvice('Any form cues for pull-ups?')).toMatchObject({
    kind: 'answer',
    text: expect.stringContaining('For Pullups,'),
  })
  expect(techniqueAdvice('Any form cues for BB squat?')).toMatchObject({
    kind: 'answer',
    text: expect.stringContaining('For Barbell Squat,'),
  })
  expect(techniqueAdvice('My shoulder hurts during pull-ups. Any form cues?')).toBeUndefined()
  expect(techniqueAdvice('I have knee pain on Barbell Squat. Any technique cues?')).toBeUndefined()
})

test('returns coherent, clean setup and execution cues for Bodyweight Squat', async () => {
  const { response, session, readHistory } = await run('How do I do a bodyweight squat?')
  expect(response.kind).toBe('answer')
  const text = response.blocks[0].text
  expect(text).toMatch(/^For Bodyweight Squat: Stand with your feet shoulder width apart\./)
  expect(text).toContain('flexing your knees and hips')
  expect(text).toContain('able, and quickly reverse')
  expect(text).not.toMatch(/,[A-Za-z]/)
  expect(text).toContain('keep your head and chest up and push your knees out.')
  expect(session).not.toHaveBeenCalled()
  expect(readHistory).not.toHaveBeenCalled()
})

test('returns structured setup, execution, and control cues for db bench press', async () => {
  const { response, session, readHistory } = await run('Give me form tips for db bench press')
  expect(response.kind).toBe('answer')
  const text = response.blocks[0].text
  expect(text).toMatch(/^For Dumbbell Bench Press, lie on a flat bench/)
  expect(text).toContain('palms facing away from you.')
  expect(text).toContain('Breathe out as you press the dumbbells up.')
  expect(text).toContain('Lower the dumbbells slowly and keep them under control.')
  expect(session).not.toHaveBeenCalled()
  expect(readHistory).not.toHaveBeenCalled()
})

test('names matching catalog variations when clarifying kettlebell swing and bench press', async () => {
  const kb = await run('How do I do a kettlebell swing?')
  expect(kb.response).toMatchObject({
    kind: 'clarification',
    question: expect.stringContaining('One-Arm Kettlebell Swings'),
  })
  expect(kb.response.question).toMatch(/does not include step-by-step instructions/i)
  expect(kb.session).not.toHaveBeenCalled()
  expect(kb.readHistory).not.toHaveBeenCalled()

  const bench = await run('Any technique cues for bench press?')
  expect(bench.response).toMatchObject({
    kind: 'clarification',
    question: expect.stringMatching(/Which exact exercise.*Dumbbell Bench Press/),
  })
  expect(bench.response.question).toContain('Barbell Bench Press - Medium Grip')
})
