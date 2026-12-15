const { retrieveKnowledgeCards, formatKnowledgeCardsForPrompt } = require('../../features/coach/knowledgeRetrieval')
const { runConstrainedCoachTurn } = require('../../features/coach/constrainedTurn')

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

describe('coach_qa knowledge injection and intent short-circuiting', () => {
  test('injects relevant knowledge cards into the coach_qa prompt', async () => {
    const prompts = []
    const session = {
      appendUserMessage: async (message) => prompts.push(message),
      generate: jest.fn()
        .mockResolvedValueOnce({ kind: 'final', content: { intent: 'coach_qa' } })
        .mockResolvedValueOnce({ kind: 'final', content: { text: 'Rest 90 seconds to keep form steady.' } }),
    }
    const result = await runConstrainedCoachTurn({
      message: 'How long should I rest between sets?',
      session,
      readHistory: jest.fn(),
      signal: new AbortController().signal,
      isCurrentProfile: () => true,
      maxOutputTokens: 500,
    })
    expect(result.response).toMatchObject({
      kind: 'answer',
      blocks: [{ text: 'Rest 90 seconds to keep form steady.' }],
    })
    expect(prompts.at(-1)).toContain('Reference guidance:')
    expect(prompts.at(-1)).toContain('Rest between sets:')
  })

  test('omits reference guidance when no knowledge card matches', async () => {
    const prompts = []
    const session = {
      appendUserMessage: async (message) => prompts.push(message),
      generate: jest.fn()
        .mockResolvedValueOnce({ kind: 'final', content: { intent: 'coach_qa' } })
        .mockResolvedValueOnce({ kind: 'final', content: { text: 'Creatine supports short-burst performance.' } }),
    }
    const result = await runConstrainedCoachTurn({
      message: 'What is creatine used for?',
      session,
      readHistory: jest.fn(),
      signal: new AbortController().signal,
      isCurrentProfile: () => true,
      maxOutputTokens: 500,
    })
    expect(result.response.kind).toBe('answer')
    expect(prompts.at(-1)).not.toContain('Reference guidance:')
  })

  test('skips intent classification for explicit load advice', async () => {
    const schemas = []
    const session = {
      appendUserMessage: jest.fn(),
      generate: jest.fn(async ({ finalResponseSchema }) => {
        schemas.push(finalResponseSchema)
        return { kind: 'final', content: { text: 'Repeat 20 kg until you hit your target reps cleanly.' } }
      }),
    }
    const result = await runConstrainedCoachTurn({
      message: 'I used 20 kg for 8 reps on Goblet Squat. What is the best weight for Goblet Squat?',
      session,
      readHistory: jest.fn(),
      signal: new AbortController().signal,
      isCurrentProfile: () => true,
      maxOutputTokens: 500,
    })
    expect(result.response).toMatchObject({
      kind: 'answer',
      blocks: [{ text: 'Repeat 20 kg until you hit your target reps cleanly.' }],
    })
    expect(schemas).toHaveLength(1)
    expect(schemas[0].properties.intent).toBeUndefined()
    expect(schemas[0].properties.text).toBeDefined()
  })

  test.each([
    'How should I manage recovery between demanding sessions?',
    'How long should I rest between demanding sessions for recovery?',
  ])('omits rest-between-sets guidance and uses 320-token cap for session recovery: %s', async (message) => {
    const prompts = []
    const tokenCaps = []
    const session = {
      appendUserMessage: async (prompt) => prompts.push(prompt),
      generate: jest.fn(async ({ finalResponseSchema, maxOutputTokens }) => {
        tokenCaps.push(maxOutputTokens)
        if (finalResponseSchema.properties.intent) return { kind: 'final', content: { intent: 'coach_qa' } }
        return { kind: 'final', content: { text: 'Space demanding sessions with easier or rest days.' } }
      }),
    }
    const result = await runConstrainedCoachTurn({
      message,
      session,
      readHistory: jest.fn(),
      signal: new AbortController().signal,
      isCurrentProfile: () => true,
      maxOutputTokens: 500,
    })
    expect(result.response.kind).toBe('answer')
    expect(prompts.at(-1)).toContain('Reference guidance:')
    expect(prompts.at(-1)).not.toContain('1–2 minutes')
    expect(prompts.at(-1)).not.toContain('warmup question')
    expect(prompts.at(-1)).not.toContain('For a substitution')
    expect(prompts.at(-1)).not.toContain('For progression')
    expect(tokenCaps.at(-1)).toBe(320)
  })

  test('injects topic-specific guidance only when relevant', async () => {
    const ask = async (message) => {
      const prompts = []
      const session = {
        appendUserMessage: async (prompt) => prompts.push(prompt),
        generate: jest.fn()
          .mockResolvedValueOnce({ kind: 'final', content: { intent: 'coach_qa' } })
          .mockResolvedValueOnce({ kind: 'final', content: { text: 'Helpful answer.' } }),
      }
      await runConstrainedCoachTurn({
        message,
        session,
        readHistory: jest.fn(),
        signal: new AbortController().signal,
        isCurrentProfile: () => true,
        maxOutputTokens: 500,
      })
      return prompts.at(-1)
    }

    const restPrompt = await ask('How long should I rest between sets?')
    expect(restPrompt).toContain('1–2 minutes')
    expect(restPrompt).not.toContain('warmup question')
    expect(restPrompt).not.toContain('For a substitution')

    const warmupPrompt = await ask('How should I warm up before heavy squats?')
    expect(warmupPrompt).toContain('warmup question')
    expect(warmupPrompt).not.toContain('1–2 minutes')
  })

  test('routes beginner how-to questions to coach_qa even if the model classifies create_workout', async () => {
    const session = {
      appendUserMessage: jest.fn(),
      generate: jest.fn()
        .mockResolvedValueOnce({ kind: 'final', content: { intent: 'create_workout' } })
        .mockResolvedValueOnce({ kind: 'final', content: { text: 'Start with two or three full-body sessions per week.' } }),
    }
    const result = await runConstrainedCoachTurn({
      message: "I'm a beginner, how should I start strength training and pick a weekly schedule?",
      session,
      readHistory: jest.fn(),
      signal: new AbortController().signal,
      isCurrentProfile: () => true,
      maxOutputTokens: 500,
    })
    expect(result.response).toMatchObject({
      kind: 'answer',
      blocks: [{ text: 'Start with two or three full-body sessions per week.' }],
    })
  })
})
