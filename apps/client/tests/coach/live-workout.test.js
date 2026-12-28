const {
  liveWorkoutIntent,
  nextSetAdvice,
  shortenWorkout,
  swapChoices,
} = require('../../../../coach/src/liveWorkout')
const { emptyCoachMemory } = require('../../../../coach/src/memory')
const { emptyTrainingPreferences } = require('../../features/settings/trainingPreferences')

const done = { id: 'one', weight: 40, reps: 8, completed: true }
const blank = { id: 'two', weight: null, reps: null, completed: false }
const target = { weight: 40, reps: 8 }
const planned = { ...blank, target, ...target }
const bench = {
  sessionId: 'ex1',
  id: 'local:exercise:Barbell_Bench_Press_-_Medium_Grip',
  name: 'Bench',
  category: 'STRENGTH',
  sessionSets: [done, blank],
}
const idle = { ...bench, sessionSets: [{ ...blank, id: 'one' }, blank] }

it.each([
  ['easy', 9],
  ['missed', 7],
])('changes just the next working set for %s feedback', (feedback, reps) => {
  const later = { ...blank, id: 'three' }
  const coach = {
    ...bench,
    coachPrescription: { sets: [{ kind: 'strength' }, { kind: 'strength' }] },
    sessionSets: [done, planned, later],
  }
  const result = nextSetAdvice([idle, coach], coach, feedback, 'lb')
  expect(result.title).toContain('88.18 lb')
  expect(result.updated[0]).toBe(idle)
  expect(result.updated[1].sessionSets).toEqual([
    done,
    { ...blank, weight: 40, reps, target: { weight: 40, reps } },
    later,
  ])
  expect(coach.sessionSets[1]).toEqual(planned)
  expect(target.reps).toBe(8)
})

it.each([
  [done, { ...blank, weight: 5 }],
  [done, { ...blank, rir: 0 }],
  [done, { ...blank, target: { weight: 35, reps: 5 } }],
  [done, { ...blank, stagedSet: { technique: 'drop-set' } }],
  [done, { ...blank, amrap: true }],
  [{ ...done, setType: 'warmup' }, blank],
  [{ ...done, rir: 1 }, blank],
  [done, blank, { ...done, id: 'three' }],
  [done],
])('gives advice without writing over protected sets %#', (...sessionSets) => {
  const item = { ...bench, sessionSets }
  expect(nextSetAdvice([item], item, 'easy', 'kg').updated).toBeUndefined()
})

it('only trims spare trailing working sets and preserves entered data and paired rounds', () => {
  const extra = { ...blank, id: 'three' }
  const full = { ...bench, sessionSets: [done, blank, extra] }
  const excluded = [
    bench,
    { ...idle, supersetGroup: 'pair' },
    { ...idle, category: 'CARDIO' },
    { ...idle, sessionSets: [blank, { ...extra, reps: 2 }] },
    { ...idle, sessionSets: [blank, { ...extra, setType: 'warmup' }] },
  ]
  const result = shortenWorkout([full, ...excluded])
  expect(result.updated).toEqual([{ ...full, sets: 2, sessionSets: [done, blank] }, ...excluded])
  expect(shortenWorkout(result.updated).updated).toBeUndefined()
  expect(full.sessionSets).toHaveLength(3)
})

it('ranks similar movements using memory and clears the old prescription on swap', () => {
  const exercise = {
    ...idle,
    coachPrescription: { sets: [{ kind: 'strength' }] },
    sessionSets: [planned],
  }
  const memory = {
    coachMemory: {
      ...emptyCoachMemory(),
      preferred: ['local:exercise:Decline_Dumbbell_Bench_Press'],
      avoided: ['local:exercise:Dumbbell_Bench_Press'],
      limitations: ['Wrist'],
    },
    trainingPreferences: { ...emptyTrainingPreferences(), equipment: ['Dumbbells'] },
  }
  const choices = swapChoices([exercise], exercise, memory)
  expect(choices[0].replacement.id).toBe('local:exercise:Decline_Dumbbell_Bench_Press')
  expect(
    choices.every(
      ({ replacement: item }) =>
        item.equipment === 'DUMBBELL' && item.primaryMuscles.includes('chest')
    )
  ).toBe(true)
  expect(choices.map((item) => item.replacement.id)).not.toContain(
    'local:exercise:Dumbbell_Bench_Press'
  )
  const [changed] = choices[0].updated
  expect(changed.id).toBe(choices[0].replacement.id)
  expect(changed.sessionId).toBe(exercise.sessionId)
  expect(changed.sessionSets).toEqual([blank])
  expect(changed.coachPrescription).toBeUndefined()
  expect(exercise.sessionSets).toEqual([planned])
})

it('protects typed values, checked sets, supersets and repeated occurrences from swaps', () => {
  for (const exercise of [
    bench,
    { ...idle, sessionSets: [planned] },
    { ...idle, supersetGroup: 'pair' },
  ]) {
    expect(swapChoices([exercise], exercise)).toEqual([])
  }
  expect(swapChoices([idle, bench], idle)).toEqual([])
})

it.each([
  ['Last set felt easy', 'easy'],
  ['My last set was too easy!', 'easy'],
  ['I missed my target', 'missed'],
  ['Shorten workout', 'shorten'],
  ['Show technique', 'technique'],
  ['Swap exercise', 'swap'],
  ['Shorten my workout draft', null],
  ['Last set felt easy but my chest hurts', null],
])('recognizes only standalone live feedback: %s', (message, intent) => {
  expect(liveWorkoutIntent(message)).toBe(intent)
})

const { interpretLiveMessage, exercisePosition } = require('../../../../coach/src/liveIntent')
const { liveReply } = require('../../../../coach/src/liveChat')
const leg = {
  ...idle,
  id: 'custom:leg',
  name: 'Leg Press',
  instructions: ['Brace before pressing.'],
}
const current = [{ ...bench, name: 'Barbell Bench Press' }, leg]

it('resolves named movements and asks before choosing between similar exercises', () => {
  expect(exercisePosition('How should I do leg presses?', current)).toBe(2)
  expect(exercisePosition('press', current)).toBe(-1)
  expect(liveReply({ intent: 'easy', exercise: -1 }, current, 'kg').changes).toBeUndefined()
  expect(liveReply({ intent: 'technique', exercise: 2 }, current, 'kg').text).toContain('Brace')
  expect(liveReply({ intent: 'progress', exercise: 0 }, current, 'kg').text).toContain(
    '1 of 4 sets complete'
  )
})

it('classifies paraphrases locally, leaves unrelated questions alone and rejects model edits', async () => {
  const mock = {
    appendUserMessage: jest.fn(),
    generate: jest
      .fn()
      .mockResolvedValueOnce({ kind: 'final', content: { intent: 'shorten', updated: [] } })
      .mockResolvedValueOnce({ kind: 'final', content: { intent: 'other' } })
      .mockResolvedValueOnce({ kind: 'final', content: { intent: 'delete' } }),
  }
  const route = (message) =>
    interpretLiveMessage(message, current, async () => mock, new AbortController().signal)
  expect(await route('The bar flew up but my wrist hurts')).toMatchObject({ intent: 'pain' })
  expect(mock.generate).not.toHaveBeenCalled()
  expect(await route('Can we wrap up sooner?')).toEqual({ intent: 'shorten', exercise: 0 })
  expect(liveReply(await route('What is RPE?'), current, 'kg')).toBeUndefined()
  expect(await route('Delete the session')).toBeNull()
})

it('explains why an easy set cannot override a different planned load or a rep cap', () => {
  const change = { ...bench, sessionSets: [done, { ...blank, target: { weight: 45, reps: 6 } }] }
  const result = liveReply(
    { intent: 'easy', exercise: 0, reserve: { reps: 6, atLeast: true } },
    [change],
    'kg'
  )
  expect(result.text).toContain('at least 6 reps in reserve')
  expect(result.text).toContain('6 at 45 kg')
  expect(result.changes).toBeUndefined()
  const capped = {
    ...bench,
    coachPrescription: {
      sets: [{ kind: 'strength' }, { kind: 'strength' }],
      guidance: { repetitionsRange: { min: 6, max: 8 } },
    },
  }
  expect(nextSetAdvice([capped], capped, 'easy', 'kg', 6).detail).toContain('6–8 rep range')
})

it.each(['I had two reps left', '0 RIR', 'I had 1 more rep in reserve'])(
  'does not increase effort for %s',
  async (message) => {
    const route = await interpretLiveMessage(
      message,
      [bench],
      jest.fn(),
      new AbortController().signal
    )
    expect(route.intent).toBe('hold')
    expect(liveReply(route, [bench], 'kg').changes).toBeUndefined()
  }
)
