const { applyWorkoutFollowUp, runConstrainedCoachTurn } = require('../../features/coach/constrainedTurn')
const { coachResponseSchema } = require('../../features/coach/contracts')
const { defaultSelection, deterministicSelection, planWorkout, validateWorkoutReview } = require('../../features/coach/workoutPlanner')
const { exerciseCatalog } = require('../../lib/exercises/catalog')

const byId = id => exerciseCatalog.find(exercise => exercise.id === id)

function mockSession() {
  return {
    appendUserMessage: async () => {},
    generate: async ({ finalResponseSchema: schema }) => {
      if (schema.properties.intent) return { kind: 'final', content: { intent: 'create_workout' } }
      const sessions = Object.fromEntries(
        Object.entries(schema.properties.sessions.properties).map(([day, daySchema]) => {
          const slots = daySchema.properties.selections.properties
          return [
            day,
            {
              selections: Object.fromEntries(
                Object.entries(slots).map(([key, slot]) => [key, slot.enum?.[0] ?? slot.const])
              ),
            },
          ]
        })
      )
      return { kind: 'final', content: { sessions } }
    },
  }
}

async function runTurn(message, workoutSelection = 'model') {
  const result = await runConstrainedCoachTurn({
    message,
    workoutSelection,
    session: mockSession(),
    readHistory: async () => { throw Error('Unexpected history read') },
    signal: new AbortController().signal,
    isCurrentProfile: () => true,
    maxOutputTokens: 1024,
  })
  expect(result.kind).toBe('response')
  expect(coachResponseSchema.safeParse(result.response).success).toBe(true)
  return result.response
}

describe('compound main movement preference & full gym anchoring', () => {
  test.each(['model', 'deterministic'])('30-minute full-gym leg workout anchors with Barbell Squat and Romanian Deadlift (%s)', async mode => {
    const request = 'Build me a 30 minute leg workout with full gym equipment'
    const response = await runTurn(request, mode)
    expect(response.kind).toBe('workout_draft')
    const names = response.workout.exercises.map(ex => byId(ex.catalogId).name)
    expect(names).toContain('Barbell Squat')
    expect(names).toContain('Romanian Deadlift')
    expect(names).not.toContain('Squats - With Bands')
    expect(names).not.toContain('Calf Raises - With Bands')
    expect(validateWorkoutReview(request, response)).toEqual([])
  })

  test.each(['model', 'deterministic'])('3-day full-gym PPL routine anchors with the five core barbell compound lifts (%s)', async mode => {
    const request = 'Create a 3-day push/pull/legs routine with full gym equipment, 30 minutes'
    const response = await runTurn(request, mode)
    expect(response.kind).toBe('routine_draft')
    expect(response.workouts).toHaveLength(3)
    const [push, pull, legs] = response.workouts.map(w => w.exercises.map(ex => byId(ex.catalogId).name))
    expect(push).toContain('Barbell Bench Press - Medium Grip')
    expect(push).toContain('Standing Military Press')
    expect(pull).toContain('Bent Over Barbell Row')
    expect(legs).toContain('Barbell Squat')
    expect(legs).toContain('Romanian Deadlift')
    expect(validateWorkoutReview(request, response)).toEqual([])
  })

  test('equipment clarification asks about main compound lifts as a preference', async () => {
    const response = await runTurn('Build me a 20 minute workout')
    expect(response.kind).toBe('clarification')
    expect(response.question).toMatch(/equipment/i)
    expect(response.question).toMatch(/full gym/i)
    expect(response.question).toMatch(/compound/i)
  })

  test('multi-turn opt-in anchors with main compounds and preserves preference across revisions', async () => {
    const turn1Prompt = 'Build me a 20 minute workout'
    const turn1 = await runTurn(turn1Prompt)
    expect(turn1.kind).toBe('clarification')

    const turn2Merged = applyWorkoutFollowUp('Full gym, yes include main compound lifts', [
      { kind: 'user', text: turn1Prompt },
      { kind: 'response', response: turn1, request: turn1Prompt },
    ])
    const turn2 = await runTurn(turn2Merged)
    expect(turn2.kind).toBe('workout_draft')
    const turn2Names = turn2.workout.exercises.map(ex => byId(ex.catalogId).name)
    expect(turn2Names).toContain('Barbell Squat')
    expect(turn2Names).toContain('Barbell Bench Press - Medium Grip')
    expect(turn2Names).toContain('Bent Over Barbell Row')

    const turn3Merged = applyWorkoutFollowUp('make it 30 minutes', [
      { kind: 'user', text: turn1Prompt },
      { kind: 'response', response: turn1, request: turn1Prompt },
      { kind: 'user', text: 'Full gym, yes include main compound lifts' },
      { kind: 'response', response: turn2, request: turn2Merged },
    ])
    expect(turn3Merged).toContain('30 minute')
    expect(turn3Merged).toMatch(/include main compound lifts/i)
    const turn3 = await runTurn(turn3Merged)
    expect(turn3.kind).toBe('workout_draft')
    const turn3Names = turn3.workout.exercises.map(ex => byId(ex.catalogId).name)
    expect(turn3Names).toContain('Barbell Squat')
    expect(turn3Names).toContain('Barbell Bench Press - Medium Grip')
  })

  test('multi-turn opt-out with isolation only returns only isolation exercises and survives revisions', async () => {
    const turn1Prompt = 'Build me a 20 minute workout'
    const turn1 = await runTurn(turn1Prompt)
    expect(turn1.kind).toBe('clarification')

    const turn2Merged = applyWorkoutFollowUp('Full gym, no main compounds, isolation only', [
      { kind: 'user', text: turn1Prompt },
      { kind: 'response', response: turn1, request: turn1Prompt },
    ])
    const turn2 = await runTurn(turn2Merged)
    expect(turn2.kind).toBe('workout_draft')
    const entries = turn2.workout.exercises.map(ex => byId(ex.catalogId))
    expect(entries.length).toBeGreaterThanOrEqual(3)
    expect(entries.every(ex => ex.mechanic === 'ISOLATION')).toBe(true)

    const turn3Merged = applyWorkoutFollowUp('make it 30 minutes', [
      { kind: 'user', text: turn1Prompt },
      { kind: 'response', response: turn1, request: turn1Prompt },
      { kind: 'user', text: 'Full gym, no main compounds, isolation only' },
      { kind: 'response', response: turn2, request: turn2Merged },
    ])
    const turn3 = await runTurn(turn3Merged)
    expect(turn3.kind).toBe('workout_draft')
    expect(turn3.workout.exercises.every(ex => byId(ex.catalogId).mechanic === 'ISOLATION')).toBe(true)
  })

  test('multi-turn opt-out with no main compounds excludes core main compound lifts', async () => {
    const turn1Prompt = 'Build me a 20 minute workout'
    const turn1 = await runTurn(turn1Prompt)
    const turn2Merged = applyWorkoutFollowUp('Full gym, no main compounds', [
      { kind: 'user', text: turn1Prompt },
      { kind: 'response', response: turn1, request: turn1Prompt },
    ])
    const turn2 = await runTurn(turn2Merged)
    expect(turn2.kind).toBe('workout_draft')
    const names = turn2.workout.exercises.map(ex => byId(ex.catalogId).name)
    for (const forbidden of [
      'Barbell Squat',
      'Barbell Bench Press - Medium Grip',
      'Romanian Deadlift',
      'Standing Military Press',
      'Bent Over Barbell Row',
      'Dumbbell Squat',
      'Dumbbell Bench Press',
    ]) {
      expect(names).not.toContain(forbidden)
    }
  })

  test('explicit no barbells and no rack override full gym setup assumptions', () => {
    const noBarbells = planWorkout('Build me a 30 minute leg workout with full gym equipment, no barbells')
    expect(noBarbells.kind).toBe('plan')
    const noBarbellEntries = noBarbells.plan.slots.flat()
    expect(noBarbellEntries.some(ex => ex.equipment === 'BARBELL')).toBe(false)
    const noBarbellPick = deterministicSelection(noBarbells.plan)
    expect(noBarbellPick).toContain('Dumbbell Squat')

    const noRack = planWorkout('Build me a 30 minute leg workout with full gym equipment, no rack')
    expect(noRack.kind).toBe('plan')
    const noRackNames = noRack.plan.slots.flat().map(ex => ex.name)
    expect(noRackNames).not.toContain('Barbell Squat')
    expect(noRackNames).toContain('Romanian Deadlift')

    const pushNoRack = planWorkout('Create a push workout with full gym equipment, no rack', 'push')
    expect(pushNoRack.kind).toBe('plan')
    const pushNoRackNames = pushNoRack.plan.slots.flat().map(ex => ex.name)
    expect(pushNoRackNames).not.toContain('Barbell Bench Press - Medium Grip')
    expect(pushNoRackNames).not.toContain('Standing Military Press')
  })

  test('profile preferCompoundLifts flag is honored when not overridden in the message', () => {
    const optedOut = planWorkout(
      'Build me a 20 minute workout with full gym equipment\nUser-supplied context: ' +
        JSON.stringify({ profile: { preferCompoundLifts: false } })
    )
    expect(optedOut.kind).toBe('plan')
    const optedOutNames = defaultSelection(optedOut.plan)
    expect(optedOutNames).not.toContain('Barbell Squat')
    expect(optedOutNames).not.toContain('Barbell Bench Press - Medium Grip')
  })
})
