const { retrieveKnowledgeCards, formatKnowledgeCardsForPrompt } = require('../../../../coach/src/knowledgeRetrieval')
const { runCoachV2Turn } = require('../../../../coach/src/v2/coachLoop')
const { createInitialCoachState } = require('../../../../coach/src/v2/stateReducer')

describe('retrieveKnowledgeCards', () => {
  test.each([
    ['How long should I rest between sets?', 'card-023'],
    ['What rest intervals should I use?', 'card-023'],
    ['What does reps in reserve (RIR) mean?', 'card-024'],
    ['What is RPE?', 'card-024'],
    ['How should I warm up before heavy squats?', 'card-031'],
    ['When should I take a deload session?', 'card-043'],
    ['How do I train for hypertrophy and muscle growth?', 'card-042'],
    ['How do I get stronger?', 'card-041'],
    ['How many days a week should I train?', 'card-002'],
    ['What is progressive overload?', 'card-018'],
    ['How should I manage soreness and recovery?', 'card-003'],
  ])('retrieves %s as a top match for %s', (query, expectedId) => {
    const matches = retrieveKnowledgeCards(query, 2)
    expect(matches.length).toBeGreaterThanOrEqual(1)
    expect(matches.length).toBeLessThanOrEqual(2)
    expect(matches.map((card) => card.id)).toContain(expectedId)
  })

  test('retrieves both hypertrophy and strength cards for comparison questions', () => {
    const ids = retrieveKnowledgeCards('Hypertrophy vs strength training: what is the difference?', 2).map((card) => card.id)
    expect(ids).toEqual(expect.arrayContaining(['card-041', 'card-042']))
  })

  test('drops low-relevance secondary cards and generic non-topical queries', () => {
    expect(retrieveKnowledgeCards('How long should I rest between sets?', 2).map((card) => card.id)).toEqual(['card-023'])
    expect(retrieveKnowledgeCards('When should I increase weight?', 2).map((card) => card.id)).toEqual(['card-019'])
    expect(retrieveKnowledgeCards('I missed a workout, should I double up?', 2).map((card) => card.id)).toEqual(['card-035'])
    expect(retrieveKnowledgeCards('What is a good workout?')).toEqual([])
    expect(retrieveKnowledgeCards('Can I do sets of 10?')).toEqual([])
  })

  test('returns no cards for unrelated questions', () => {
    expect(retrieveKnowledgeCards('What is creatine used for?')).toEqual([])
    expect(retrieveKnowledgeCards('How do I file my taxes?')).toEqual([])
    expect(formatKnowledgeCardsForPrompt([])).toBeUndefined()
  })
})

describe('Coach V2 knowledge lookup integration', () => {
  test('passes matching knowledge card observations to narrate on lookup', async () => {
    const narrate = jest.fn(async () => 'Rest 90 seconds to keep form steady.')
    const brain = {
      act: jest.fn(async () => ({ action: 'lookup', tool: 'knowledge', query: 'How long should I rest between sets?' })),
      narrate,
    }
    const result = await runCoachV2Turn({
      message: 'How long should I rest between sets?',
      state: createInitialCoachState(),
      history: [],
      brain,
      signal: new AbortController().signal,
      isCurrentProfile: () => true,
    })
    expect(result.kind).toBe('response')
    expect(result.response).toMatchObject({
      kind: 'answer',
      blocks: [{ text: 'Rest 90 seconds to keep form steady.' }],
    })
    expect(narrate).toHaveBeenCalledTimes(1)
    expect(narrate.mock.calls[0][0].observations.join('\n')).toContain('Rest between sets:')
  })

  test('passes no-match note when no knowledge card matches', async () => {
    const narrate = jest.fn(async () => 'Creatine supports short-burst performance.')
    const brain = {
      act: jest.fn(async () => ({ action: 'lookup', tool: 'knowledge', query: 'What is creatine used for?' })),
      narrate,
    }
    const result = await runCoachV2Turn({
      message: 'What is creatine used for?',
      state: createInitialCoachState(),
      history: [],
      brain,
      signal: new AbortController().signal,
      isCurrentProfile: () => true,
    })
    expect(result.kind).toBe('response')
    expect(result.response.kind).toBe('answer')
    expect(narrate.mock.calls[0][0].observations.join('\n')).toContain('No specific knowledge card matched.')
  })
})
