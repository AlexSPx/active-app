const {
  planWorkout,
  defaultSelection,
  deterministicSelection,
  renderWorkout,
  validateSelection,
  variedCatalogSelections,
  sessionsMeetVariation,
  validateWorkoutReview,
  workoutRequestText,
} = require('../../features/coach/workoutPlanner')
const {
  parseWorkoutSchedule,
  workoutSessionFocuses,
  workoutSessionRequests,
  workoutVariation,
} = require('../../features/coach/workoutSchedule')
const { exerciseCatalog } = require('../../lib/exercises/catalog')

const byId = new Map(exerciseCatalog.map(exercise => [exercise.id, exercise]))

function renderPlan(request, focus) {
  const result = planWorkout(request, focus)
  expect(result.kind).toBe('plan')
  const selection = deterministicSelection(result.plan) ?? defaultSelection(result.plan)
  expect(validateSelection(result.plan, { selections: selection }).errors).toEqual([])
  const draft = renderWorkout(result.plan, selection)
  expect(validateWorkoutReview(request, draft)).toEqual([])
  return { plan: result.plan, draft, selection }
}

describe('workoutPlanner production constraint regressions', () => {
  describe('short durations', () => {
    test('trims default exercise count when sets are fixed on a short duration', () => {
      const { plan, draft } = renderPlan('Create a 15-minute full-gym workout with 3 sets')
      expect(plan.partial).toBe(false)
      expect(draft.workout.exercises.every(ex => ex.sets.length === 3)).toBe(true)
      expect(draft.workout.schedule.estimatedSeconds).toBeLessThanOrEqual(15 * 60)
      expect(draft.workout.schedule.estimatedSeconds).toBeGreaterThanOrEqual(12 * 60)

      const tenMin = renderPlan('Create a 10-minute bodyweight workout with 3 sets')
      expect(tenMin.plan.partial).toBe(true)
      expect(tenMin.draft.workout.exercises).toHaveLength(1)
      expect(tenMin.draft.workout.exercises[0].sets).toHaveLength(3)
      expect(tenMin.draft.workout.schedule.estimatedSeconds).toBeLessThanOrEqual(10 * 60)
    })

    test('fits a default warm-up inside a short session while preserving explicit warm-up time', () => {
      const { plan, draft } = renderPlan('Create a 5-minute bodyweight workout with a warm-up')
      expect(plan.partial).toBe(false)
      expect(draft.workout.schedule.estimatedSeconds).toBe(300)
      expect(draft.workout.preparation[0].durationSeconds).toBe(180)
      const explicit = renderPlan('Create a 5-minute bodyweight workout with a 5-minute warm-up')
      expect(explicit.draft.workout.preparation[0].durationSeconds).toBe(300)
      expect(explicit.plan.partial).toBe(true)
    })

    test('preserves explicit exercise count and sets as a partial when they exceed a non-limit short duration', () => {
      const { plan, draft } = renderPlan('Create a 15-minute full-gym workout with 4 exercises and 3 sets')
      expect(plan.partial).toBe(true)
      expect(draft.workout.exercises).toHaveLength(4)
      expect(draft.workout.exercises.every(ex => ex.sets.length === 3)).toBe(true)
    })

    test('does not misparse hyphenated warm-up or cool-down durations as named exercises', () => {
      const { plan, draft } = renderPlan('Create a 10-minute bodyweight workout with a 2-minute warm-up and 2-minute cool-down')
      expect(plan.partial).toBe(false)
      expect(draft.workout.preparation).toEqual([
        expect.objectContaining({ kind: 'warmup', durationSeconds: 120 }),
        expect.objectContaining({ kind: 'cooldown', durationSeconds: 120 }),
      ])
      expect(draft.workout.schedule.estimatedSeconds).toBeLessThanOrEqual(10 * 60)
    })

    test('treats explicit max/limit phrasing as a hard duration cap', () => {
      const { plan, draft } = renderPlan('Create a full-gym workout with 5 exercises, 10 minutes max')
      expect(plan.partial).toBe(true)
      expect(draft.workout.schedule.estimatedSeconds).toBeLessThanOrEqual(10 * 60)
    })

    test('does not treat exercise-count caps as a duration limit', () => {
      const { plan, draft } = renderPlan('Create a 20-minute full-gym workout with at most 4 exercises')
      expect(plan.partial).toBe(false)
      expect(plan.durationTargetMinimumSeconds).toBe(16 * 60)
      expect(draft.workout.schedule.estimatedSeconds).toBeGreaterThanOrEqual(16 * 60)
      expect(draft.workout.schedule.estimatedSeconds).toBeLessThanOrEqual(20 * 60)
    })

    test('parses decimal warm-up durations and fits warm-up plus cool-down in a 5-minute session', () => {
      const decimal = renderPlan('Create a 10-minute bodyweight workout with a 2.5-minute warm-up')
      expect(decimal.plan.partial).toBe(false)
      expect(decimal.draft.workout.preparation).toEqual([
        expect.objectContaining({ kind: 'warmup', durationSeconds: 150 }),
      ])
      expect(decimal.draft.workout.schedule.estimatedSeconds).toBeLessThanOrEqual(10 * 60)

      const both = renderPlan('Create a 5-minute bodyweight workout with a warm-up and a cool-down')
      expect(both.plan.partial).toBe(false)
      expect(both.draft.workout.preparation).toEqual([
        expect.objectContaining({ kind: 'warmup', durationSeconds: 120 }),
        expect.objectContaining({ kind: 'cooldown', durationSeconds: 60 }),
      ])
      expect(both.draft.workout.schedule.estimatedSeconds).toBe(300)
    })
  })

  describe('equipment exclusions', () => {
    test('does not let movement restrictions or separate clauses exclude listed equipment', () => {
      for (const request of [
        'Create a 20-minute workout with no jumping, using two dumbbells',
        'Create a workout with no jumping and two dumbbells',
        'No machines, I have two dumbbells',
        'Create a leg workout without squats using a barbell',
      ]) {
        const result = planWorkout(request)
        expect(result.kind).toBe('plan')
      }

      const fullGymNoMach = planWorkout('Full gym, no machines, use dumbbells')
      expect(fullGymNoMach.kind).toBe('plan')
      const allEquip = new Set(fullGymNoMach.plan.slots.flat().map(e => e.equipment))
      expect(allEquip.has('MACHINE')).toBe(false)
      expect(allEquip.has('DUMBBELL')).toBe(true)
    })

    test.each([
      ["Create a full-gym leg workout, I can't use machines", 'MACHINE'],
      ['Create a full-gym leg workout, I cannot use barbells', 'BARBELL'],
      ['Create a full-gym leg workout, don\u2019t use machines', 'MACHINE'],
      ['Create a full-gym workout, no barbells, cables, or machines', 'MACHINE'],
      ['Create a full-gym workout, no barbells\nUser-supplied context: {"equipment":["full gym"]}', 'BARBELL'],
    ])('excludes negated equipment across slots for %s', (request, banned) => {
      const { plan } = renderPlan(request)
      const slotEquip = plan.slots.flat().map(exercise => exercise.equipment)
      expect(slotEquip).not.toContain(banned)
    })

    test('does not parse "bodyweight exercises" as "eight exercises"', () => {
      const { draft } = renderPlan('Create a 4-exercise workout with bodyweight exercises')
      expect(draft.workout.exercises).toHaveLength(4)

      const noBw = planWorkout('Create a workout with two dumbbells, no bodyweight exercises')
      expect(noBw.kind).toBe('plan')
      expect(noBw.plan.slots.length).toBeLessThanOrEqual(6)
      expect(noBw.plan.slots.flat().every(exercise => exercise.equipment === 'DUMBBELL')).toBe(true)
    })
  })

  describe('no jumping and low-impact restrictions', () => {
    test.each([
      'Create a 15-minute HIIT bodyweight workout with no jumping',
      'Create a 15-minute HIIT bodyweight workout, avoid jumping',
      'Create a 15-minute HIIT bodyweight workout without jumping',
      'Create a 15-minute HIIT bodyweight workout with no jumps',
      'Create a 15-minute low-impact HIIT bodyweight workout',
      'Create a 15-minute HIIT bodyweight workout, no plyometrics',
      'Create a 15-minute HIIT bodyweight workout\nUser-supplied context: {"profile":{"limitations":["avoid jumping"]}}',
    ])('excludes plyometric and jumping catalog movements for %s', request => {
      const { plan } = renderPlan(request)
      const allExercises = plan.slots.flat()
      expect(allExercises.some(exercise => exercise.category === 'PLYOMETRICS')).toBe(false)
      expect(allExercises.some(exercise => /jump|plyo|\b(?:hop(?:s|ping)?|burpees?|bounding)\b/i.test(`${exercise.name} ${exercise.instructions.join(' ')}`))).toBe(false)
    })
  })

  describe('beginner ability levels', () => {
    const intermediateWithoutFloorException = exercise =>
      exercise.level !== 'BEGINNER' && !(exercise.floorVariationCue && exercise.equipment === 'DUMBBELL')

    test.each([
      'Create a full-gym workout, no advanced exercises',
      "I'm a beginner, not intermediate, full-gym workout",
      'Beginner full-gym workout, avoid expert movements',
      'Create a beginner full-gym workout\nUser-supplied context: {"profile":{"trainingAge":"advanced"}}',
      'Create a novice full-gym workout\nUser-supplied context: {"profile":{"trainingAge":"intermediate"}}',
    ])('keeps beginner-only slots for %s', request => {
      const { plan } = renderPlan(request)
      const disallowed = plan.slots.flat().filter(intermediateWithoutFloorException)
      expect(disallowed).toEqual([])
    })

    test('still allows intermediate exercises when explicitly requested over a beginner profile', () => {
      const { plan } = renderPlan('Create an intermediate full-gym workout\nUser-supplied context: {"profile":{"trainingAge":"beginner"}}')
      expect(plan.slots.flat().some(intermediateWithoutFloorException)).toBe(true)
    })
  })

  describe('multi-day routines', () => {
    test('supports 3-day full-body routines with no repeated exercises at beginner level', () => {
      const request = 'Create a 3-day full-body routine with no repeated exercises, full gym'
      const schedule = parseWorkoutSchedule(workoutRequestText(request))
      expect(schedule).toEqual({ kind: 'weekly', sessions: 3, split: 'shared' })
      const focuses = workoutSessionFocuses(schedule)
      const plans = workoutSessionRequests(request, schedule).map((req, index) => {
        const res = planWorkout(req, focuses[index])
        expect(res.kind).toBe('plan')
        return res.plan
      })
      const variation = workoutVariation(request)
      expect(variation).toBe('disjoint')
      const selections = variedCatalogSelections(plans, variation)
      expect(selections).not.toBeNull()
      expect(sessionsMeetVariation(selections, variation)).toBe(true)
      expect(new Set(selections.flat()).size).toBe(selections.flat().length)
      selections.forEach((names, index) => {
        expect(validateSelection(plans[index], { selections: names }).errors).toEqual([])
      })
    })

    test('combines beginner, no jumping, dumbbell equipment, short duration, and varied multi-day routine', () => {
      const request = 'Create a beginner 3-day full-body routine with varied workouts, no jumping, using two dumbbells, 20 minutes'
      const schedule = parseWorkoutSchedule(workoutRequestText(request))
      expect(schedule).toEqual({ kind: 'weekly', sessions: 3, split: 'shared' })
      const focuses = workoutSessionFocuses(schedule)
      const plans = workoutSessionRequests(request, schedule).map((req, index) => {
        const res = planWorkout(req, focuses[index])
        expect(res.kind).toBe('plan')
        return res.plan
      })
      const variation = workoutVariation(request)
      const defaults = plans.map(defaultSelection)
      expect(sessionsMeetVariation(defaults, variation)).toBe(true)
      const selections = variedCatalogSelections(plans, variation)
      expect(selections).not.toBeNull()
      expect(sessionsMeetVariation(selections, variation)).toBe(true)
      selections.forEach((names, index) => {
        const draft = renderWorkout(plans[index], names)
        expect(draft.workout.schedule.estimatedSeconds).toBeLessThanOrEqual(20 * 60)
        for (const item of draft.workout.exercises) {
          const entry = byId.get(item.catalogId)
          expect(['DUMBBELL', 'BODY_ONLY']).toContain(entry.equipment)
          expect(entry.category).not.toBe('PLYOMETRICS')
        }
      })
    })

    test('recognizes additional variation phrasings', () => {
      expect(workoutVariation("Create a 3-day full-body routine, don't repeat exercises")).toBe('disjoint')
      expect(workoutVariation('Create a 3-day full-body routine with unique workouts')).toBe('distinct')
      expect(workoutVariation('Create a 3-day full-body routine with varied exercises')).toBe('distinct')
    })
  })
})
