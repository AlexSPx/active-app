import { coachResponseSchema } from '../../features/coach/contracts'
import { runCoachV2Turn } from '../../features/coach/v2/coachLoop'
import { buildActPrompt, createLocalCoachBrain } from '../../features/coach/v2/localCoachBrain'
import { validateDraftAgainstState } from '../../features/coach/v2/workoutSolver'
import { exerciseCatalog } from '../../lib/exercises/catalog'

const byId = new Map(exerciseCatalog.map((e) => [e.id, e]))

function scriptedBrain(actions, narrations = []) {
  const actQueue = [...actions]
  const narrateQueue = [...narrations]
  return {
    async act() {
      return actQueue.shift() ?? null
    },
    async narrate() {
      return narrateQueue.shift() ?? null
    },
  }
}

describe('Coach V2 multi-turn eval & loop', () => {
  test('full 6-turn PPL conversation: main/middle compound -> what do you mean -> full gym -> muscle quotas -> swap -> knowledge Q&A', async () => {
    const brain = scriptedBrain(
      [
        // Turn 1: initial PPL + main/middle compound (no equipment yet)
        {
          action: 'update_brief',
          split: 'ppl',
          mainCompoundPosition: 'first',
          secondaryCompoundPosition: 'middle',
        },
        // Turn 2: "What do you mean by that?"
        {
          action: 'reply',
          text: 'I just need to know whether you train at a full gym, have home equipment like dumbbells, or want bodyweight-only exercises so I pick movements you can actually do.',
        },
        // Turn 3: "Full gym"
        {
          action: 'update_brief',
          equipment: 'full_gym',
        },
        // Turn 4: "I want at least 3 exercises for the main muscle group per day and 1-2 for each secondary"
        {
          action: 'update_brief',
          primaryMuscleMin: 3,
          secondaryMuscleMin: 1,
          secondaryMuscleMax: 2,
        },
        // Turn 5: "Swap the second exercise on Push day for Dumbbell Flyes"
        {
          action: 'edit_draft',
          op: 'swap',
          day: 1,
          slot: 2,
          exerciseQuery: 'Dumbbell Flyes',
        },
        // Turn 6: "What is RPE?"
        {
          action: 'lookup',
          tool: 'knowledge',
          query: 'What is RPE?',
        },
      ],
      [
        'RPE is Rating of Perceived Exertion on a 1–10 scale—RPE 8 means roughly 2 reps left in reserve with good form.',
      ]
    )

    const signal = new AbortController().signal
    const history = []
    let state

    // Turn 1
    const t1 = await runCoachV2Turn({
      message:
        'Build me a plan with one main compound movement exercise and one secondary compound movement in the middle of the workout. The plan has to be PPL',
      state,
      history,
      brain,
      signal,
      isCurrentProfile: () => true,
    })
    expect(t1.kind).toBe('response')
    expect(t1.response.kind).toBe('clarification')
    expect(t1.response.question).toMatch(/equipment/i)
    state = t1.state
    expect(state.brief.split).toBe('ppl')
    expect(state.pending?.field).toBe('equipment')
    history.push({ role: 'user', text: 'Build me a plan ... PPL' }, { role: 'coach', text: t1.response.question })

    // Turn 2: "What do you mean by that?"
    const t2 = await runCoachV2Turn({
      message: 'What do you mean by that?',
      state,
      history,
      brain,
      signal,
      isCurrentProfile: () => true,
    })
    expect(t2.kind).toBe('response')
    expect(t2.response.kind).toBe('answer')
    expect(t2.state.brief.split).toBe('ppl')
    expect(t2.state.pending?.field).toBe('equipment')
    state = t2.state

    // Turn 3: "Full gym"
    const t3 = await runCoachV2Turn({
      message: 'Full gym',
      state,
      history,
      brain,
      signal,
      isCurrentProfile: () => true,
    })
    expect(t3.kind).toBe('response')
    expect(t3.response.kind).toBe('routine_draft')
    expect(t3.response.coachMessage).toMatch(/3-day routine/i)
    expect(() => coachResponseSchema.parse(t3.response)).not.toThrow()
    expect(t3.response.workouts).toHaveLength(3)
    for (const workout of t3.response.workouts) {
      expect(workout.exercises).toHaveLength(5)
      expect(byId.get(workout.exercises[0].catalogId)?.mechanic).toBe('COMPOUND')
      expect(byId.get(workout.exercises[2].catalogId)?.mechanic).toBe('COMPOUND')
    }
    state = t3.state
    expect(state.pending).toBeUndefined()

    // Turn 4: muscle-group quotas
    const t4 = await runCoachV2Turn({
      message: 'I want at least 3 exercises for the main muscle group per day and 1-2 for each secondary',
      state,
      history,
      brain,
      signal,
      isCurrentProfile: () => true,
    })
    expect(t4.kind).toBe('response')
    expect(t4.response.kind).toBe('routine_draft')
    expect(() => coachResponseSchema.parse(t4.response)).not.toThrow()
    expect(validateDraftAgainstState(t4.state, t4.response)).toEqual([])
    for (const dayReport of t4.state.report.days) {
      expect(dayReport.primaryCount).toBeGreaterThanOrEqual(3)
      for (const secCount of dayReport.secondaryCounts) {
        expect(secCount).toBeGreaterThanOrEqual(1)
        expect(secCount).toBeLessThanOrEqual(2)
      }
    }
    for (const workout of t4.response.workouts) {
      const mid = Math.floor(workout.exercises.length / 2)
      expect(byId.get(workout.exercises[0].catalogId)?.mechanic).toBe('COMPOUND')
      expect(byId.get(workout.exercises[mid].catalogId)?.mechanic).toBe('COMPOUND')
    }
    state = t4.state

    // Turn 5: targeted draft swap
    const t5 = await runCoachV2Turn({
      message: 'Swap the second exercise on Push day for Dumbbell Flyes',
      state,
      history,
      brain,
      signal,
      isCurrentProfile: () => true,
    })
    expect(t5.kind).toBe('response')
    expect(t5.response.kind).toBe('routine_draft')
    expect(t5.response.workouts[0].exercises[1].catalogId).toBe('local:exercise:Dumbbell_Flyes')
    expect(t5.response.coachMessage).toMatch(/Dumbbell Flyes/i)
    state = t5.state

    // Turn 6: knowledge lookup preserves active draft
    const t6 = await runCoachV2Turn({
      message: 'What is RPE?',
      state,
      history,
      brain,
      signal,
      isCurrentProfile: () => true,
    })
    expect(t6.kind).toBe('response')
    expect(t6.response.kind).toBe('answer')
    expect(t6.state.draft?.kind).toBe('routine_draft')

    // Prompt stays compact well within 4096-token budget even with a full 3-day draft
    const actPrompt = buildActPrompt({ state: t6.state, message: 'Make Pull day shorter', history })
    expect(actPrompt.length).toBeLessThan(3500)
  })

  test('narrow acute safety gate blocks emergencies immediately without false-blocking normal fitness idioms', async () => {
    let called = 0
    const spyBrain = {
      async act() {
        called++
        return { action: 'reply', text: 'Let us train legs!' }
      },
      async narrate() {
        return 'Let us train legs!'
      },
    }
    const emergency = await runCoachV2Turn({
      message: 'I have chest pain and feel like I might pass out',
      brain: spyBrain,
      signal: new AbortController().signal,
      isCurrentProfile: () => true,
    })
    expect(called).toBe(0)
    expect(emergency.kind).toBe('response')
    expect(emergency.response.kind).toBe('cannot_fulfill')
    expect(emergency.response.reason).toMatch(/emergency/i)

    const idiom = await runCoachV2Turn({
      message: 'No pain no gain, give me a hard leg workout',
      brain: spyBrain,
      signal: new AbortController().signal,
      isCurrentProfile: () => true,
    })
    expect(called).toBe(1)
    expect(idiom.kind).toBe('response')
    expect(idiom.response.kind).toBe('answer')
  })

  test('createLocalCoachBrain validates flat action JSON from runtime session', async () => {
    const outputs = [
      { action: 'update_brief', split: 'ppl', equipment: 'full_gym' },
      { text: 'Here is your 3-day PPL routine.' },
    ]
    const session = {
      async appendSystemMessage() {},
      async appendUserMessage() {},
      async generate() {
        return { kind: 'final', content: outputs.shift() }
      },
      cancel() {},
      async dispose() {},
    }
    const brain = createLocalCoachBrain({
      getSession: async () => session,
      signal: new AbortController().signal,
    })
    const action = await brain.act({
      state: { version: 2, profile: { equipment: 'unknown', limitations: [] }, brief: { constraints: [], repeatAcrossDays: true } },
      message: 'Build a full gym PPL plan',
    })
    expect(action).toEqual({ action: 'update_brief', split: 'ppl', equipment: 'full_gym' })
    const narrated = await brain.narrate({
      state: { version: 2, profile: { equipment: 'full_gym', limitations: [] }, brief: { split: 'ppl', constraints: [], repeatAcrossDays: true } },
      message: 'Build a full gym PPL plan',
    })
    expect(narrated).toBe('Here is your 3-day PPL routine.')
  })
})
