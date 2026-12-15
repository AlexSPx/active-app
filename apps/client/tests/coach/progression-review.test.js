const {
  runConstrainedCoachTurn,
  coachConversationContext,
} = require('../../features/coach/constrainedTurn')
const { coachResponseSchema } = require('../../features/coach/contracts')
const { CoachHistoryRepository } = require('../../lib/repositories/CoachHistoryRepository')

function progressionTurns({
  readHistory = async () => ({ kind: 'success', records: [], limitations: [] }),
  extract,
}) {
  return async (message, previous) => {
    const result = await runConstrainedCoachTurn({
      message,
      progression: { previous, extract },
      session: {
        appendUserMessage: async () => {},
        generate: jest.fn(),
      },
      readHistory,
      signal: new AbortController().signal,
      isCurrentProfile: () => true,
      maxOutputTokens: 500,
      now: () => new Date('2026-11-28T12:00:00Z'),
    })
    expect(result.kind).toBe('response')
    return coachResponseSchema.parse(result.response)
  }
}

test('hydrates the review from the log and requires confirmation after edits', async () => {
  const repository = new CoachHistoryRepository({
    getAllAsync: async () => [
      {
        id: 'latest',
        created_at: '2026-11-25T12:00:00Z',
        start_time: null,
        exercise_records: JSON.stringify([
          {
            exerciseId: 'local:exercise:Leg_Press',
            exerciseName: 'Leg Press',
            reps: [8, 8, 8],
            weight: [36, 36, 36],
          },
        ]),
      },
    ],
  })
  const generate = jest.fn(async () => ({
    kind: 'final',
    content: {
      current_kg: 39,
      next_kg: 39,
      min_reps: 5,
      max_reps: 8,
      completed_reps: [5, 5, 5],
      reps_in_reserve: 3,
    },
  }))
  const turn = progressionTurns({
    readHistory: (query) => repository.readHistory(query),
    extract: generate,
  })
  const draft = await turn(
    'Review my progression for Leg Press: The next weight is 39 kg. I had 3 reps left.'
  )
  expect(draft).toMatchObject({
    kind: 'progression_review',
    facts: { current_kg: 36, completed_reps: [8, 8, 8] },
    loggedSets: {
      recordId: 'latest',
      exerciseId: 'local:exercise:Leg_Press',
      setIndices: [0, 1, 2],
      fields: ['current_kg', 'completed_reps'],
    },
  })
  const context = coachConversationContext([{ kind: 'response', response: draft }])
  expect(context).not.toContain('current_kg')
  expect(context).not.toContain('loggedSets')
  const uncertain = await turn('Actually make that 4.', draft)
  expect(uncertain).toMatchObject({ kind: 'progression_review', needsClarification: true })
  expect(await turn('confirm progression', uncertain)).toMatchObject({
    kind: 'progression_review',
    needsClarification: true,
  })
  for (const correction of [
    'Maybe the next load is 43 kg.',
    'The next weight is 40 kg or 42 kg.',
    'Next weight is 43.',
  ]) {
    const draftWithOptions = await turn(correction, draft)
    expect(draftWithOptions).toMatchObject({
      needsClarification: true,
      facts: { next_kg: 39 },
    })
    expect(await turn('confirm progression', draftWithOptions)).toMatchObject({
      kind: 'progression_review',
      needsClarification: true,
    })
  }
  const cleared = await turn("Ignore the next weight I gave you. I haven't checked it.", draft)
  expect(cleared).toMatchObject({ kind: 'progression_review', facts: { next_kg: null } })
  expect(await turn('confirm progression', cleared)).toMatchObject({
    kind: 'progression_review',
    notice: 'Fill in the unknown fields before confirming.',
  })
  const edited = await turn('My new target is 8 to 10 reps.', draft)
  expect(edited).toMatchObject({ kind: 'progression_review', facts: { min_reps: 8, max_reps: 10 } })
  expect(await turn('confirm progression', edited)).toMatchObject({
    kind: 'answer',
    blocks: [
      {
        text: 'Keep 36 kg and aim to add one rep to a set below 10.',
        evidence: [{ kind: 'record', id: 'latest' }],
      },
    ],
  })
  const manualWeight = await turn('edit progression {"current_kg":37}', edited)
  expect(manualWeight.loggedSets.fields).toEqual(['completed_reps'])
  const manualSets = await turn('edit progression {"completed_reps":[7,7,7]}', manualWeight)
  expect(manualSets.loggedSets).toBeUndefined()
  expect(generate).toHaveBeenCalledTimes(0)
})

test('keeps unexplained model values out of a no-log review', async () => {
  const extract = jest.fn(async () => ({
    kind: 'final',
    content: {
      current_kg: 70,
      next_kg: 70,
      min_reps: 8,
      max_reps: 10,
      completed_reps: [10, 10, 10],
      reps_in_reserve: 2,
    },
  }))
  const turn = progressionTurns({ extract })
  const draft = await turn(
    'Review my progression for Barbell Row: My target is 8 to 10 reps. The next load is 70 kg. I had 2 reps left.'
  )
  expect(draft).toMatchObject({
    kind: 'progression_review',
    facts: {
      current_kg: null,
      next_kg: 70,
      min_reps: 8,
      max_reps: 10,
      completed_reps: null,
      reps_in_reserve: 2,
    },
  })
  expect(await turn('confirm progression', draft)).toMatchObject({
    kind: 'progression_review',
    notice: 'Fill in the unknown fields before confirming.',
  })
  const withCompletedSets = await turn(
    'Review my progression for Barbell Row: Completed reps were 10, 10 and 10. The next load is 70 kg.'
  )
  expect(withCompletedSets).toMatchObject({
    kind: 'progression_review',
    facts: {
      current_kg: null,
      next_kg: 70,
      min_reps: null,
      max_reps: null,
      completed_reps: [10, 10, 10],
      reps_in_reserve: null,
    },
  })
  expect(extract).toHaveBeenCalledTimes(2)
})

test('confirms explicitly reported weight and completed reps through the extractor', async () => {
  const extract = jest.fn(async () => ({
    kind: 'final',
    content: {
      current_kg: 100,
      next_kg: 115,
      min_reps: 3,
      max_reps: 5,
      completed_reps: [5, 5, 5],
      reps_in_reserve: 2,
    },
  }))
  const turn = progressionTurns({ extract })
  const draft = await turn(
    'Review my progression for Barbell Squat: I squatted 100 kg for 5, 5 and 5; my target is 3 to 5; the next load is 115 kg; and I had 2 reps left.'
  )
  expect(draft).toMatchObject({
    kind: 'progression_review',
    facts: { current_kg: 100, next_kg: 115, completed_reps: [5, 5, 5] },
  })
  expect(await turn('confirm progression', draft)).toMatchObject({
    kind: 'answer',
    blocks: [{ text: 'Try 115 kg at the low end of your 3–5 rep range.', evidence: [] }],
  })
  expect(extract).toHaveBeenCalledTimes(1)
  extract.mockResolvedValueOnce({
    kind: 'final',
    content: { ...draft.facts, completed_reps: [5, 5, 2] },
  })
  const misreadSets = await turn(
    'Review my progression for Barbell Squat: I squatted 100 kg for 5, 5 and 5; my target is 3 to 5; the next load is 115 kg; and I had 2 reps left.'
  )
  expect(misreadSets).toMatchObject({
    kind: 'progression_review',
    facts: { current_kg: 100, next_kg: 115, completed_reps: null },
  })
  expect(await turn('confirm progression', misreadSets)).toMatchObject({
    kind: 'progression_review',
    notice: 'Fill in the unknown fields before confirming.',
  })
})

test('blocks confirmation until the specific unresolved field is corrected', async () => {
  const turn = progressionTurns({ extract: jest.fn() })
  const initial = await turn('Review my progression for Barbell Row')
  const filled = await turn(
    'edit progression {"current_kg":60,"next_kg":65,"min_reps":8,"max_reps":10,"completed_reps":[10,10,10],"reps_in_reserve":2}',
    initial
  )
  const ambiguous = await turn('The next weight is 70 kg or 75 kg.', filled)
  const unrelatedEdit = await turn('edit progression {"reps_in_reserve":3}', ambiguous)
  expect(await turn('confirm progression', unrelatedEdit)).toMatchObject({
    kind: 'progression_review',
    facts: { next_kg: 65, reps_in_reserve: 3 },
    notice: 'Please resolve the unclear correction before confirming.',
  })
  const corrected = await turn('The next weight is 66 kg.', unrelatedEdit)
  expect(await turn('confirm progression', corrected)).toMatchObject({
    kind: 'answer',
    blocks: [{ text: 'Try 66 kg at the low end of your 8–10 rep range.' }],
  })
  const withdrawn = await turn("I don't remember my completed sets.", corrected)
  expect(await turn('confirm progression', withdrawn)).toMatchObject({
    kind: 'progression_review',
    facts: { completed_reps: null },
    notice: 'Fill in the unknown fields before confirming.',
  })
})

test('accepts colon-formatted UI labels, strips trailing punctuation, and rejects extreme values', async () => {
  const turn = progressionTurns({ extract: jest.fn() })
  const initial = await turn('Review my progression for Leg Press.')
  expect(initial).toMatchObject({ kind: 'progression_review', exercise: 'Leg Press' })

  const updated = await turn(
    'Working weight: 60 kg. Next weight: 65 kg. Target reps: 8-10. Completed reps were 10, 10, 10. Reps in reserve: 2.',
    initial
  )
  expect(updated).toMatchObject({
    kind: 'progression_review',
    facts: {
      current_kg: 60,
      next_kg: 65,
      min_reps: 8,
      max_reps: 10,
      completed_reps: [10, 10, 10],
      reps_in_reserve: 2,
    },
  })
  expect(updated.needsClarification).toBeUndefined()

  const extremeEdit = await turn('edit progression {"current_kg":1000}', updated)
  expect(extremeEdit).toMatchObject({
    kind: 'progression_review',
    facts: { current_kg: 60 },
    notice: 'The edit could not be read. Check the field names and values.',
  })
})
