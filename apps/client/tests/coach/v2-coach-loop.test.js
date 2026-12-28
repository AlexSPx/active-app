import { coachResponseSchema } from '../../../../coach/src/contracts'
import { runCoachV2Turn } from '../../../../coach/src/v2/coachLoop'
import { buildActPrompt, createLocalCoachBrain } from '../../../../coach/src/v2/localCoachBrain'
import { validateDraftAgainstState } from '../../../../coach/src/v2/workoutSolver'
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

describe('saved routine expansion', () => {
  const request =
    'I want to expand my PPL routine to a 4 day by adding 1 push and 1 pull days. The new push day should have a compound first exercise military press and a secondary compound bench press in the middle of the workout as a beginner of the chest muscle training.'
  const workouts = ['Push', 'Pull', 'Legs'].map((id) => ({ id }))
  const routine = {
    id: 'saved',
    name: 'PPL',
    updatedAt: 'v1',
    routineType: 'SEQUENTIAL',
    pattern: workouts.map(({ id }, index) => ({
      dayType: 'WORKOUT',
      workoutId: id,
      dayIndex: index + 1,
    })),
  }
  const library = { routines: [routine], workouts, activeRoutineId: routine.id }
  const turn = async (message, state, data = library, pool) =>
    runCoachV2Turn({
      message,
      state,
      readLibrary: async () => data,
      pool,
      brain: scriptedBrain([]),
      signal: new AbortController().signal,
      isCurrentProfile: () => true,
    })

  test('keeps the target, conflict and exact lift positions through the live follow-ups', async () => {
    const first = await turn(request)
    expect(first.response.question).toMatch(/3 .*2 .*5 .*4/)
    const gym = await turn('Full gym.', first.state)
    expect(gym.response.question).toMatch(/5 total/)
    const next = await turn(
      "Can't you take my current routine and add just 2 mors days?",
      gym.state
    )
    const last = await turn('I want you just to add 2 more days to it.', next.state)
    for (const result of [next, last]) {
      expect(result.response).toMatchObject({
        kind: 'routine_draft',
        appendTo: { id: 'saved', updatedAt: 'v1' },
      })
      expect(result.response.workouts.map((w) => w.title)).toEqual(['Push', 'Pull'])
      const exercises = result.response.workouts[0].exercises
      expect(exercises[0].catalogId).toMatch(/Standing_Military_Press/)
      expect(exercises[Math.floor(exercises.length / 2)].catalogId).toMatch(
        /Barbell_Bench_Press_-_Medium_Grip/
      )
      expect(validateDraftAgainstState(result.state, result.response)).toEqual([])
    }
  })

  test('requires an unambiguous saved target and never substitutes an unavailable press', async () => {
    const missing = await turn(request, undefined, { routines: [], workouts: [] })
    expect(missing.response.question).toMatch(/no saved routines/i)
    const ambiguous = await turn(request, undefined, {
      ...library,
      routines: [routine, { ...routine, id: 'other' }],
    })
    expect(ambiguous.response.question).toMatch(/unique name/)
    const selected = await turn('current routine', ambiguous.state)
    expect(selected.response.question).toMatch(/5 total/)
    const conflict = await turn('Full gym', selected.state)
    const failed = await turn('5 total', conflict.state, library, [])
    expect(failed.response.question).toMatch(/cannot place/)
  })

  test('keeps library lookups separate and cancels without generating a draft', async () => {
    const { isExpansionRequest } = require('../../../../coach/src/v2/routineExpansion')
    const first = await turn(request)
    expect(isExpansionRequest('Show my current routine', first.state)).toBe(false)
    const cancelled = await turn('cancel', first.state)
    expect(cancelled.response.kind).toBe('answer')
    expect(cancelled.state.expansion).toBeUndefined()
  })
  test.each([
    ['Add a pull day to my current routine, full gym', ['Pull']],
    ['Append a legs day to my PPL routine, full gym', ['Legs']],
    ['Add upper and lower days to my current routine, full gym', ['Upper', 'Lower']],
    ['Add a full-body day to my current routine, full gym', ['Full Body']],
    ['Add pull and push days to my PPL routine, full gym', ['Pull', 'Push']],
  ])('adds the requested workouts in order for %s', async(message,titles)=>{
    const result = await turn(message)
    expect(result.response.kind).toBe('routine_draft')
    expect(result.response.appendTo.id).toBe('saved')
    expect(result.response.workouts.map(w=>w.title)).toEqual(titles)
    expect(validateDraftAgainstState(result.state,result.response)).toEqual([])
  })

  test('a four-day total needs a single choice and retains the requested Push lifts',async()=>{
    const first = await turn(request)
    const four = await turn('four total',first.state)
    expect(four.response.question).toMatch(/which workout/i)
    const choose = await turn('Push',four.state)
    expect(choose.response.question).toMatch(/equipment/i)
    const result = await turn('Full gym',choose.state)
    expect(result.response.workouts).toHaveLength(1)
    const {exercises}=result.response.workouts[0]
    expect(exercises[0].catalogId).toMatch(/Standing_Military_Press/)
    expect(exercises[Math.floor(exercises.length/2)].catalogId).toMatch(/Barbell_Bench_Press/)
    expect(result.response.coachMessage).toMatch(/4 training days total/)
  })

  test('an active routine change requires an explicit new selection', async()=>{
    const first = await turn('Add a legs day to my current routine')
    const data={...library,activeRoutineId:'new',routines:[routine,{...routine,id:'new',name:'Winter'}]}
    const gym=await turn('Full gym',first.state,data)
    expect(gym.response.question).toMatch(/differs/)
    const selected=await turn('Winter',gym.state,data)
    expect(selected.response.appendTo.id).toBe('new')
    expect(selected.response.workouts.map(w=>w.title)).toEqual(['Legs'])
  })

  test('keeps the home inventory through follow-up choices',async()=>{
    const ask=await turn('Expand my PPL routine to 4 days with dumbbells only')
    const result=await turn('Upper',ask.state)
    expect(result.response.kind).toBe('routine_draft')
    expect(result.response.workouts[0].exercises.every(e=>['DUMBBELL','BODY_ONLY'].includes(byId.get(e.catalogId).equipment))).toBe(true)
  })

  test('does not apply pending expansion when asked for a fresh plan',async()=>{
    const ask=await turn(request)
    const result=await runCoachV2Turn({state:ask.state,message:'Build a new full gym legs workout',
    brain:scriptedBrain([{action:'update_brief',equipment:'full_gym',split:'single',focus:'legs'}]),
    signal:new AbortController().signal,isCurrentProfile:()=>true})
    expect(result.response.kind).toBe('workout_draft')
    expect(result.state.expansion).toBeUndefined()
  })

  test('preserves appendTo across follow-up draft refinements and slot edits', async () => {
    const initial = await turn('Add pull and push days to my PPL routine, full gym')
    expect(initial.response.kind).toBe('routine_draft')
    expect(initial.response.appendTo).toMatchObject({ id: 'saved', title: 'PPL', updatedAt: 'v1' })

    const shorter = await runCoachV2Turn({
      state: initial.state,
      message: 'Keep sessions under 30 minutes',
      readLibrary: async () => library,
      brain: scriptedBrain([
        { action: 'update_brief', constraints: [{ kind: 'duration', scope: 'all', maxMinutes: 30 }] },
      ]),
      signal: new AbortController().signal,
      isCurrentProfile: () => true,
    })
    expect(shorter.response.kind).toBe('routine_draft')
    expect(shorter.response.appendTo).toEqual(initial.response.appendTo)
    expect(shorter.response.routine.title).toBe('PPL')

    const edited = await runCoachV2Turn({
      state: shorter.state,
      message: 'Give exercise 1 on day 1 4 sets',
      readLibrary: async () => library,
      brain: scriptedBrain([{ action: 'edit_draft', op: 'set_sets', day: 0, slot: 0, sets: 4 }]),
      signal: new AbortController().signal,
      isCurrentProfile: () => true,
    })
    expect(edited.response.kind).toBe('routine_draft')
    expect(edited.response.appendTo).toEqual(initial.response.appendTo)
    expect(edited.response.workouts[0].exercises[0].sets).toHaveLength(4)
  })
})

describe('history grounding and local brain constraint guards', () => {
  test('replaces hallucinated narrated history counts with deterministic grounded fallback', async () => {
    const narrate = jest.fn(async () => 'You completed 1 workout')
    const makeBrain = () => ({
      act: async () => ({
        action: 'lookup',
        tool: 'history',
        query: 'How many workouts did I complete in the last 7 days?',
      }),
      narrate,
    })

    const empty = await runCoachV2Turn({
      message: 'How many workouts did I complete in the last 7 days?',
      brain: makeBrain(),
      readHistory: async () => ({ kind: 'success', records: [] }),
      signal: new AbortController().signal,
      isCurrentProfile: () => true,
    })
    expect(empty.kind).toBe('response')
    expect(empty.response.kind).toBe('answer')
    expect(empty.response.blocks[0].text).toMatch(/\b0 workouts\b/)

    const two = await runCoachV2Turn({
      message: 'How many workouts did I complete in the last 7 days?',
      brain: makeBrain(),
      readHistory: async () => ({
        kind: 'success',
        records: [
          { id: 's1', exercises: [{ exerciseId: 'e1', repetitions: [10], weightsKg: [60], durationSeconds: null }] },
          { id: 's2', exercises: [{ exerciseId: 'e1', repetitions: [8], weightsKg: [65], durationSeconds: null }] },
        ],
      }),
      signal: new AbortController().signal,
      isCurrentProfile: () => true,
    })
    expect(two.kind).toBe('response')
    expect(two.response.blocks[0].text).toMatch(/\b2 workouts\b/)

    narrate.mockClear()
    const unavailable = await runCoachV2Turn({
      message: 'How many workouts did I complete in the last 7 days?',
      brain: makeBrain(),
      signal: new AbortController().signal,
      isCurrentProfile: () => true,
    })
    expect(unavailable.kind).toBe('response')
    expect(unavailable.response.blocks[0].text).toMatch(/unavailable/i)
    expect(narrate).not.toHaveBeenCalled()
  })

  test('guards history lookups, spelled-out day counts, schemes, remove ops, and day-scoped counts', async () => {
    const { createLocalCoachBrain } = require('../../../../coach/src/v2/localCoachBrain')
    const { createInitialCoachState } = require('../../../../coach/src/v2/stateReducer')
    const runAct = async (rawContent, message) => {
      const brain = createLocalCoachBrain({
        getSession: async () => ({
          appendSystemMessage: async () => {},
          appendUserMessage: async () => {},
          generate: async () => ({ kind: 'final', content: rawContent }),
          dispose: async () => {},
        }),
        signal: new AbortController().signal,
      })
      return brain.act({ state: createInitialCoachState(), message })
    }

    expect(
      await runAct(
        { action: 'lookup', tool: 'knowledge', query: 'workout frequency' },
        'How many workouts did I complete in the last 7 days?'
      )
    ).toEqual({
      action: 'lookup',
      tool: 'history',
      query: 'How many workouts did I complete in the last 7 days?',
    })

    expect(
      await runAct(
        { action: 'update_brief', split: 'ppl', day: 1 },
        'Make a six-day push/pull/legs split for hypertrophy in a full gym.'
      )
    ).toMatchObject({
      action: 'update_brief',
      split: 'ppl',
      daysPerWeek: 6,
      equipment: 'full_gym',
    })
    expect(
      (
        await runAct(
          { action: 'update_brief', split: 'ppl', day: 1 },
          'Make a six-day push/pull/legs split for hypertrophy in a full gym.'
        )
      ).day
    ).toBeUndefined()

    expect(
      await runAct(
        { action: 'update_brief', split: 'full_body', maxMinutes: 30 },
        'Create one full body gym workout in 30 minutes or less.'
      )
    ).toMatchObject({
      action: 'update_brief',
      split: 'single',
      focus: 'full_body',
      equipment: 'full_gym',
      maxMinutes: 30,
    })

    expect(
      await runAct(
        { action: 'lookup', tool: 'catalog', query: 'single legs' },
        'Give me a single legs workout for muscular endurance in a full gym, 15 to 18 reps and 45 seconds rest.'
      )
    ).toMatchObject({
      action: 'update_brief',
      split: 'single',
      focus: 'legs',
      equipment: 'full_gym',
      repsMin: 15,
      repsMax: 18,
      restSeconds: 45,
    })

    expect(
      await runAct(
        { action: 'edit_draft', day: 2, slot: 4, exerciseQuery: 'deadlifts' },
        'Remove exercise 4 from day 2.'
      )
    ).toEqual({ action: 'edit_draft', op: 'remove', day: 2, slot: 4 })

    expect(
      await runAct(
        { action: 'edit_draft', day: 1, slot: 2, reps: 10 },
        'Give exercise 2 on day 1 exactly 4 sets. Leave the rest alone.'
      )
    ).toEqual({ action: 'edit_draft', op: 'set_scheme', day: 1, slot: 2, sets: 4 })

    expect(
      await runAct(
        { action: 'edit_draft', day: 3, exerciseQuery: 'exercises' },
        'Give day 3 exactly 5 exercises.'
      )
    ).toEqual({
      action: 'update_brief',
      day: 3,
      exerciseCountMin: 5,
      exerciseCountMax: 5,
    })

    expect(
      await runAct(
        { action: 'edit_draft', day: 1, exerciseQuery: 'exercises' },
        'Give every day 5 exercises.'
      )
    ).toEqual({
      action: 'update_brief',
      exerciseCountMin: 5,
      exerciseCountMax: 5,
    })

    expect(
      await runAct(
        { action: 'edit_draft', op: 'remove', day: 1, slot: 1, exerciseQuery: 'Barbell Bench Press' },
        'Actually I have only dumbbells.'
      )
    ).toEqual({ action: 'update_brief', equipment: ['dumbbells'] })

    expect(
      await runAct(
        { action: 'lookup', tool: 'knowledge', query: 'no equipment' },
        'Actually I have no equipment.'
      )
    ).toEqual({ action: 'update_brief', equipment: 'bodyweight' })

    const pushAct = await runAct(
      {
        action: 'update_brief',
        focus: 'push',
        equipment: 'full_gym',
        exerciseCountMin: 1,
        exerciseCountMax: 10,
        mainCompoundPosition: 'first',
        secondaryCompoundPosition: 'middle',
      },
      'One push workout for muscle growth, full gym, intermediate. Include Dumbbell Shoulder Press.'
    )
    expect(pushAct).toMatchObject({
      action: 'update_brief',
      split: 'single',
      focus: 'push',
      equipment: 'full_gym',
      includeExercise: 'Dumbbell Shoulder Press',
    })
    expect(pushAct.exerciseCountMin).toBeUndefined()
    expect(pushAct.mainCompoundPosition).toBeUndefined()

    expect(
      await runAct({ action: 'reply', text: 'ok' }, 'Switch to dumbbells.')
    ).toEqual({ action: 'update_brief', equipment: ['dumbbells'] })

    expect(
      await runAct({ action: 'edit_draft', op: 'add', day: 2, exerciseQuery: 'exercises' }, 'Put 5 exercises on day 2.')
    ).toEqual({ action: 'update_brief', day: 2, exerciseCountMin: 5, exerciseCountMax: 5 })

    expect(
      await runAct({ action: 'edit_draft', op: 'add', day: 1, exerciseQuery: 'exercises' }, 'Set 4 exercises per workout.')
    ).toEqual({ action: 'update_brief', exerciseCountMin: 4, exerciseCountMax: 4 })

    expect(
      await runAct(
        { action: 'update_brief', split: 'full_body', equipment: 'full_gym' },
        'Build a 3-day full body gym routine with a 35-minute cap.'
      )
    ).toMatchObject({ action: 'update_brief', split: 'full_body', daysPerWeek: 3, maxMinutes: 35 })
  })
})
