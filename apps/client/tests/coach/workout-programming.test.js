const { runConstrainedCoachTurn } = require('../../features/coach/constrainedTurn')
const { planWorkout, defaultSelection, renderWorkout, validateWorkoutReview } = require('../../features/coach/workoutPlanner')
const { exerciseCatalog } = require('../../lib/exercises/catalog')

const floorPatterns = [/squat/i, /push.?ups?/i, /bridge/i, /dead bug/i]
const legPatterns = [/squat|lunge|leg press/i, /deadlift/i, /calf raise/i, /leg curl/i]

async function generateWorkout(message, workoutSelection) {
  let selectionCalls = 0
  const session = {
    appendUserMessage: async () => {},
    generate: async ({ finalResponseSchema: schema }) => {
      const slots = schema.properties.sessions?.properties.day_1.properties.selections.properties
      if (!slots) return { kind: 'final', content: { intent: 'create_workout' } }
      selectionCalls++
      const selections = Object.fromEntries(Object.entries(slots).map(([key, slot]) => [key, slot.enum?.at(-1) ?? slot.const]))
      return { kind: 'final', content: { sessions: { day_1: { selections } } } }
    },
  }
  const result = await runConstrainedCoachTurn({
    message, workoutSelection, session, readHistory: async () => { throw Error('Unexpected history read') },
    signal: new AbortController().signal, isCurrentProfile: () => true, maxOutputTokens: 1024,
  })
  expect(selectionCalls).toBe(workoutSelection === 'model' ? 1 : 0)
  expect(result.kind).toBe('response')
  expect(result.repaired).toBe(false)
  expect(result.response.kind).toBe('workout_draft')
  return result.response
}

describe.each(['model', 'deterministic'])('%s selection', workoutSelection => {
  test.each([
    ['Build me a 20 minute bodyweight workout at home', 20, floorPatterns, true],
    ['Build me a 20 minute beginner home workout with no equipment', 20, floorPatterns, true],
    ['Build me a 30 minute leg workout with full gym equipment', 30, legPatterns, false],
  ])('fits %s with complementary movements', async (request, minutes, patterns, noEquipment) => {
    const message = noEquipment
      ? request + '\nUser-supplied context: ' + JSON.stringify({ equipment: ['full gym'] })
      : request
    const draft = await generateWorkout(message, workoutSelection)
    const exercises = draft.workout.exercises.map(selection => exerciseCatalog.find(exercise => exercise.id === selection.catalogId))
    const names = exercises.map(exercise => exercise.name)
    for (const pattern of patterns) expect(names.filter(name => pattern.test(name))).toHaveLength(1)
    if (noEquipment) expect(exercises.every(exercise => exercise.equipment === 'BODY_ONLY')).toBe(true)
    else expect(exercises.every(exercise => exercise.primaryMuscles.some(muscle => ['quadriceps', 'hamstrings', 'glutes', 'calves'].includes(muscle)))).toBe(true)
    expect(draft.workout.schedule.estimatedSeconds).toBeGreaterThanOrEqual((minutes - 1) * 60)
    expect(draft.workout.schedule.estimatedSeconds).toBeLessThanOrEqual(minutes * 60)
    expect(draft.assumptions.join(' ')).not.toContain('PARTIAL WORKOUT')
    expect(validateWorkoutReview(message, draft)).toEqual([])
  })
})

test('an underfilled duration stays partial when exercise count and volume are fixed', () => {
  const request = 'Build a 30-minute full gym leg workout with only Goblet Squat, 2 sets of 8 reps and 90 seconds rest.'
  const result = planWorkout(request)
  expect(result.kind).toBe('plan')
  const draft = renderWorkout(result.plan, defaultSelection(result.plan))
  expect(draft.assumptions.join(' ')).toMatch(/PARTIAL WORKOUT.*requested 30-minute session/)
  expect(draft.workout.exercises).toEqual([
    expect.objectContaining({ catalogId: 'local:exercise:Goblet_Squat', guidance: { restSeconds: 90 }, sets: [
      { kind: 'strength', repetitions: 8, load: { kind: 'user_selected' } },
      { kind: 'strength', repetitions: 8, load: { kind: 'user_selected' } },
    ] }),
  ])
  expect(validateWorkoutReview(request, draft)).toEqual([])
})
