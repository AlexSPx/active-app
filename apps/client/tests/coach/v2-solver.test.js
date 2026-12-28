import { coachResponseSchema } from '../../../../coach/src/contracts'
import { exerciseCatalog } from '../../lib/exercises/catalog'
import {
  applyAsk,
  applyBriefUpdate,
  applySolverResult,
  createInitialCoachState,
} from '../../../../coach/src/v2/stateReducer'
import {
  FOCUS_SPECS,
  solveWorkoutBrief,
  validateDraftAgainstState,
} from '../../../../coach/src/v2/workoutSolver'
import { mutateDraft } from '../../../../coach/src/v2/draftMutator'

const catalogById = new Map(exerciseCatalog.map((exercise) => [exercise.id, exercise]))

describe('Coach v2 solver, state reducer, and draft mutator', () => {
  test('3-turn PPL transcript resolves equipment, builds 3-day PPL, and enforces muscle quotas + compound slots', () => {
    // Turn 1: PPL + main compound first + secondary compound in middle (equipment unknown)
    let state = createInitialCoachState()
    state = applyBriefUpdate(state, {
      action: 'update_brief',
      split: 'ppl',
      mainCompoundPosition: 'first',
      secondaryCompoundPosition: 'middle',
    })

    const turn1 = solveWorkoutBrief(state)
    expect(turn1.report.ok).toBe(false)
    expect(turn1.draft).toBeUndefined()
    expect(turn1.report.failures).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          rule: 'equipment',
          detail: 'equipment_unknown',
          suggestion: expect.any(String),
        }),
      ])
    )

    state = applyAsk(state, 'equipment', 'What equipment do you have access to?')
    expect(state.pending?.field).toBe('equipment')

    // Turn 2: equipment = 'full_gym' -> 3-day PPL routine (5 exercises/day, compounds at 0 and 2)
    state = applyBriefUpdate(state, {
      action: 'update_brief',
      equipment: 'full_gym',
    })
    expect(state.pending).toBeUndefined()

    const turn2 = solveWorkoutBrief(state)
    expect(turn2.report.ok).toBe(true)
    expect(turn2.report.failures).toEqual([])
    expect(turn2.draft).toBeDefined()
    expect(turn2.draft.kind).toBe('routine_draft')
    expect(() => coachResponseSchema.parse(turn2.draft)).not.toThrow()

    state = applySolverResult(state, turn2)
    expect(validateDraftAgainstState(state, turn2.draft)).toEqual([])
    expect(turn2.draft.workouts).toHaveLength(3)
    expect(turn2.report.days.map((d) => d.focus)).toEqual(['push', 'pull', 'legs'])

    for (const workout of turn2.draft.workouts) {
      expect(workout.exercises).toHaveLength(5)
      const first = catalogById.get(workout.exercises[0].catalogId)
      const middle = catalogById.get(workout.exercises[2].catalogId)
      expect(first?.mechanic).toBe('COMPOUND')
      expect(middle?.mechanic).toBe('COMPOUND')
    }

    // Turn 3: primaryMuscleMin: 3, secondaryMuscleMin: 1, secondaryMuscleMax: 2
    state = applyBriefUpdate(state, {
      action: 'update_brief',
      primaryMuscleMin: 3,
      secondaryMuscleMin: 1,
      secondaryMuscleMax: 2,
    })

    const turn3 = solveWorkoutBrief(state)
    expect(turn3.report.ok).toBe(true)
    expect(turn3.report.failures).toEqual([])
    expect(turn3.draft).toBeDefined()
    expect(turn3.draft.kind).toBe('routine_draft')
    expect(() => coachResponseSchema.parse(turn3.draft)).not.toThrow()

    state = applySolverResult(state, turn3)
    expect(validateDraftAgainstState(state, turn3.draft)).toEqual([])
    expect(turn3.draft.workouts).toHaveLength(3)

    turn3.draft.workouts.forEach((workout, dayIndex) => {
      const dayReport = turn3.report.days[dayIndex]
      const spec = FOCUS_SPECS[dayReport.focus]
      const exercises = workout.exercises.map((item) => catalogById.get(item.catalogId))

      // No duplicates
      expect(new Set(workout.exercises.map((e) => e.catalogId)).size).toBe(workout.exercises.length)

      // Primary muscle >= 3
      const primaryCount = exercises.filter((ex) =>
        ex?.primaryMuscles.some((m) => spec.primary.includes(m))
      ).length
      expect(primaryCount).toBeGreaterThanOrEqual(3)
      expect(dayReport.primaryCount).toBe(primaryCount)

      // Each secondary muscle group between 1 and 2
      spec.secondary.forEach((groupMuscles, groupIndex) => {
        const secondaryCount = exercises.filter((ex) =>
          ex?.primaryMuscles.some((m) => groupMuscles.includes(m))
        ).length
        expect(secondaryCount).toBeGreaterThanOrEqual(1)
        expect(secondaryCount).toBeLessThanOrEqual(2)
        expect(dayReport.secondaryCounts[groupIndex]).toBe(secondaryCount)
      })

      // Main compound at index 0 and secondary compound at Math.floor(len / 2)
      const first = exercises[0]
      const middle = exercises[Math.floor(exercises.length / 2)]
      expect(first?.mechanic).toBe('COMPOUND')
      expect(first?.primaryMuscles.some((m) => spec.primary.includes(m))).toBe(true)
      expect(middle?.mechanic).toBe('COMPOUND')
    })
  })

  test('partial replanning preserves compatible prior exercises and records changes', () => {
    let state = createInitialCoachState()
    state = applyBriefUpdate(state, {
      action: 'update_brief',
      split: 'ppl',
      equipment: 'full_gym',
      mainCompoundPosition: 'first',
      secondaryCompoundPosition: 'middle',
    })

    const initial = solveWorkoutBrief(state)
    expect(initial.report.ok).toBe(true)
    state = applySolverResult(state, initial)

    const initialFirstIds = initial.draft.workouts.map((w) => w.exercises[0].catalogId)

    // Add a 6th exercise per day: prior exercises should largely be kept
    state = applyBriefUpdate(state, {
      action: 'update_brief',
      exerciseCountMin: 6,
      exerciseCountMax: 6,
    })

    const replanned = solveWorkoutBrief(state)
    expect(replanned.report.ok).toBe(true)
    expect(() => coachResponseSchema.parse(replanned.draft)).not.toThrow()
    expect(validateDraftAgainstState(state, replanned.draft)).toEqual([])

    replanned.draft.workouts.forEach((workout, dayIndex) => {
      expect(workout.exercises).toHaveLength(6)
      expect(workout.exercises[0].catalogId).toBe(initialFirstIds[dayIndex])
      const keptCount = replanned.report.days[dayIndex].slots.filter((slot) => slot.kept).length
      expect(keptCount).toBeGreaterThanOrEqual(3)
    })

    expect(Array.isArray(replanned.report.changes)).toBe(true)
    expect(replanned.report.changes.length).toBeGreaterThan(0)
  })

  test('reports relaxations when constraints conflict or duration cannot be met', () => {
    // 1. exercise_count max conflicts with muscle_count minimums
    let state = createInitialCoachState()
    state = applyBriefUpdate(state, {
      action: 'update_brief',
      split: 'ppl',
      equipment: 'full_gym',
      exerciseCountMax: 3,
      primaryMuscleMin: 3,
      secondaryMuscleMin: 1,
    })

    const countConflict = solveWorkoutBrief(state)
    expect(countConflict.report.ok).toBe(true)
    expect(countConflict.report.relaxations.some((r) => r.rule === 'exercise_count')).toBe(true)

    // 2. Impossible duration constraint relaxes duration
    let durationState = createInitialCoachState()
    durationState = applyBriefUpdate(durationState, {
      action: 'update_brief',
      split: 'single',
      equipment: 'full_gym',
      exerciseCountMin: 6,
      maxMinutes: 10,
    })

    const durationConflict = solveWorkoutBrief(durationState)
    expect(durationConflict.report.ok).toBe(true)
    expect(durationConflict.report.relaxations.some((r) => r.rule === 'duration')).toBe(true)
  })

  test('mutateDraft supports swap, set_scheme, move, add, and remove purely and validly', () => {
    let state = createInitialCoachState()
    state = applyBriefUpdate(state, {
      action: 'update_brief',
      split: 'ppl',
      equipment: 'full_gym',
    })
    const solved = solveWorkoutBrief(state)
    expect(solved.report.ok).toBe(true)
    const original = solved.draft
    const snapshotBefore = JSON.stringify(original)

    // Pick a chest exercise not already on day 1 for swap/add
    const day1Ids = new Set(original.workouts[0].exercises.map((e) => e.catalogId))
    const swapCandidate = exerciseCatalog.find(
      (ex) =>
        !ex.retired &&
        ex.category === 'STRENGTH' &&
        ex.primaryMuscles.includes('chest') &&
        !day1Ids.has(ex.id)
    )
    expect(swapCandidate).toBeDefined()

    // swap
    const swapped = mutateDraft(original, {
      op: 'swap',
      day: 1,
      slot: 2,
      exerciseQuery: swapCandidate.name,
    })
    expect(swapped.ok).toBe(true)
    expect(swapped.summary).toBeTruthy()
    expect(swapped.draft.workouts[0].exercises[1].catalogId).toBe(swapCandidate.id)
    expect(() => coachResponseSchema.parse(swapped.draft)).not.toThrow()
    // Original draft untouched (pure)
    expect(JSON.stringify(original)).toBe(snapshotBefore)

    // set_scheme (single slot)
    const schemedSlot = mutateDraft(swapped.draft, {
      op: 'set_scheme',
      day: 1,
      slot: 1,
      sets: 5,
      reps: 5,
      restSeconds: 180,
    })
    expect(schemedSlot.ok).toBe(true)
    const firstEx = schemedSlot.draft.workouts[0].exercises[0]
    expect(firstEx.sets).toHaveLength(5)
    expect(firstEx.sets.every((s) => s.kind === 'strength' && s.repetitions === 5)).toBe(true)
    expect(firstEx.guidance?.restSeconds).toBe(180)
    expect(firstEx.guidance?.repetitionsRange).toEqual({ min: 5, max: 5 })
    expect(() => coachResponseSchema.parse(schemedSlot.draft)).not.toThrow()

    // set_scheme (whole workout when slot omitted)
    const schemedDay = mutateDraft(schemedSlot.draft, {
      op: 'set_scheme',
      day: 2,
      sets: 4,
      reps: 10,
      restSeconds: 90,
    })
    expect(schemedDay.ok).toBe(true)
    for (const ex of schemedDay.draft.workouts[1].exercises) {
      expect(ex.sets).toHaveLength(4)
      expect(ex.sets.every((s) => s.kind === 'strength' && s.repetitions === 10)).toBe(true)
      expect(ex.guidance?.restSeconds).toBe(90)
    }
    expect(() => coachResponseSchema.parse(schemedDay.draft)).not.toThrow()

    // move
    const beforeMoveIds = schemedDay.draft.workouts[0].exercises.map((e) => e.catalogId)
    const moved = mutateDraft(schemedDay.draft, {
      op: 'move',
      day: 1,
      slot: 2,
      targetSlot: 4,
    })
    expect(moved.ok).toBe(true)
    expect(moved.draft.workouts[0].exercises[3].catalogId).toBe(beforeMoveIds[1])
    expect(moved.draft.workouts[0].exercises).toHaveLength(beforeMoveIds.length)
    expect(() => coachResponseSchema.parse(moved.draft)).not.toThrow()

    // add
    const day1AfterMoveIds = new Set(moved.draft.workouts[0].exercises.map((e) => e.catalogId))
    const addCandidate = exerciseCatalog.find(
      (ex) =>
        !ex.retired &&
        ex.category === 'STRENGTH' &&
        ex.primaryMuscles.includes('triceps') &&
        !day1AfterMoveIds.has(ex.id)
    )
    expect(addCandidate).toBeDefined()

    const added = mutateDraft(moved.draft, {
      op: 'add',
      day: 1,
      exerciseQuery: addCandidate.name,
      sets: 3,
      reps: 12,
      restSeconds: 60,
    })
    expect(added.ok).toBe(true)
    expect(added.draft.workouts[0].exercises).toHaveLength(beforeMoveIds.length + 1)
    expect(added.draft.workouts[0].exercises.at(-1).catalogId).toBe(addCandidate.id)
    expect(() => coachResponseSchema.parse(added.draft)).not.toThrow()

    // remove
    const removed = mutateDraft(added.draft, {
      op: 'remove',
      day: 1,
      slot: added.draft.workouts[0].exercises.length,
    })
    expect(removed.ok).toBe(true)
    expect(removed.draft.workouts[0].exercises).toHaveLength(beforeMoveIds.length)
    expect(removed.draft.workouts[0].exercises.some((e) => e.catalogId === addCandidate.id)).toBe(false)
    expect(() => coachResponseSchema.parse(removed.draft)).not.toThrow()

    // Error cases
    expect(mutateDraft(original, { op: 'swap', day: 9, slot: 1, exerciseQuery: swapCandidate.name }).ok).toBe(false)
    expect(mutateDraft(original, { op: 'swap', day: 1, slot: 1, exerciseQuery: 'Nonexistent_XYZ_Exercise' }).ok).toBe(false)
    expect(
      mutateDraft(original, {
        op: 'add',
        day: 1,
        exerciseQuery: original.workouts[0].exercises[0].catalogId,
      }).ok
    ).toBe(false)
    expect(mutateDraft(original, { op: 'move', day: 1, slot: 1, targetSlot: 99 }).ok).toBe(false)

    // workout_draft support + preventing removal of the last exercise
    let singleState = createInitialCoachState()
    singleState = applyBriefUpdate(singleState, {
      action: 'update_brief',
      split: 'single',
      equipment: 'full_gym',
      exerciseCountMin: 1,
      exerciseCountMax: 1,
    })
    const singleSolved = solveWorkoutBrief(singleState)
    expect(singleSolved.report.ok).toBe(true)
    expect(singleSolved.draft.kind).toBe('workout_draft')

    const cannotRemoveLast = mutateDraft(singleSolved.draft, { op: 'remove', slot: 1 })
    expect(cannotRemoveLast.ok).toBe(false)

    const singleSchemed = mutateDraft(singleSolved.draft, {
      op: 'set_scheme',
      slot: 1,
      sets: 4,
      reps: 8,
    })
    expect(singleSchemed.ok).toBe(true)
    expect(singleSchemed.draft.kind).toBe('workout_draft')
    expect(singleSchemed.draft.workout.exercises[0].sets).toHaveLength(4)
    expect(() => coachResponseSchema.parse(singleSchemed.draft)).not.toThrow()
  })

  test('validateDraftAgainstState rejects tampered drafts', () => {
    let state = createInitialCoachState()
    state = applyBriefUpdate(state, {
      action: 'update_brief',
      split: 'ppl',
      equipment: 'full_gym',
      mainCompoundPosition: 'first',
      secondaryCompoundPosition: 'middle',
      primaryMuscleMin: 3,
      secondaryMuscleMin: 1,
      secondaryMuscleMax: 2,
    })
    const solved = solveWorkoutBrief(state)
    expect(solved.report.ok).toBe(true)
    expect(validateDraftAgainstState(state, solved.draft)).toEqual([])

    const isolationExercise = exerciseCatalog.find(
      (ex) => !ex.retired && ex.mechanic === 'ISOLATION' && ex.primaryMuscles.includes('triceps')
    )
    expect(isolationExercise).toBeDefined()

    // 1. Tamper slot 0 (main_compound) with an isolation exercise
    const badMain = structuredClone(solved.draft)
    badMain.workouts[0].exercises[0].catalogId = isolationExercise.id
    const mainErrors = validateDraftAgainstState(state, badMain)
    expect(mainErrors.some((e) => e.includes('main_compound'))).toBe(true)

    // 2. Tamper middle slot (secondary_compound) with an isolation exercise
    const badMiddle = structuredClone(solved.draft)
    const midIndex = Math.floor(badMiddle.workouts[0].exercises.length / 2)
    badMiddle.workouts[0].exercises[midIndex].catalogId = isolationExercise.id
    const middleErrors = validateDraftAgainstState(state, badMiddle)
    expect(middleErrors.some((e) => e.includes('secondary_compound'))).toBe(true)

    // 3. Duplicate exercise within a day
    const duplicated = structuredClone(solved.draft)
    duplicated.workouts[0].exercises[1].catalogId = duplicated.workouts[0].exercises[0].catalogId
    const dupErrors = validateDraftAgainstState(state, duplicated)
    expect(dupErrors.some((e) => e.includes('duplicate exercise'))).toBe(true)

    // 4. Equipment violation against bodyweight-only state
    const bwState = applyBriefUpdate(state, { action: 'update_brief', equipment: 'bodyweight' })
    const equipErrors = validateDraftAgainstState(bwState, solved.draft)
    expect(equipErrors.some((e) => e.includes('unavailable equipment'))).toBe(true)

    // 5. Invalid schema (empty exercises)
    const emptyWorkout = structuredClone(solved.draft)
    emptyWorkout.workouts[0].exercises = []
    const schemaErrors = validateDraftAgainstState(state, emptyWorkout)
    expect(schemaErrors.some((e) => e.startsWith('schema:'))).toBe(true)
  })

  test('programming quality: full-body covers push+pull+legs, push orders compounds first, and multi-day alternates arms', () => {
    // 1. Dumbbell-only full-body covers lower + push + pull (never 0 back exercises)
    let home = createInitialCoachState()
    home.profile.experience = 'BEGINNER'
    home = applyBriefUpdate(home, {
      action: 'update_brief',
      split: 'single',
      focus: 'full_body',
      equipment: ['dumbbells'],
    })
    const homeSolved = solveWorkoutBrief(home)
    expect(homeSolved.report.ok).toBe(true)
    const homeMuscles = homeSolved.draft.workout.exercises.flatMap(
      (e) => catalogById.get(e.catalogId)?.primaryMuscles ?? []
    )
    expect(homeMuscles.some((m) => ['quadriceps', 'hamstrings', 'glutes'].includes(m))).toBe(true)
    expect(homeMuscles.includes('chest')).toBe(true)
    expect(homeMuscles.some((m) => ['lats', 'middle back'].includes(m))).toBe(true)

    // 2. Push workout places all compounds before isolations and avoids two flat presses
    let push = createInitialCoachState()
    push = applyBriefUpdate(push, {
      action: 'update_brief',
      split: 'single',
      focus: 'push',
      equipment: 'full_gym',
      includeExercise: 'Dumbbell Shoulder Press',
    })
    const pushSolved = solveWorkoutBrief(push)
    expect(pushSolved.report.ok).toBe(true)
    const pushMechanics = pushSolved.draft.workout.exercises.map(
      (e) => catalogById.get(e.catalogId)?.mechanic
    )
    const firstIso = pushMechanics.indexOf('ISOLATION')
    const lastComp = pushMechanics.lastIndexOf('COMPOUND')
    if (firstIso >= 0 && lastComp >= 0) expect(lastComp).toBeLessThan(firstIso)
    const pushIds = pushSolved.draft.workout.exercises.map((e) => e.catalogId)
    expect(
      pushIds.includes('local:exercise:Barbell_Bench_Press_-_Medium_Grip') &&
        pushIds.includes('local:exercise:Dumbbell_Bench_Press')
    ).toBe(false)

    // 3. 3-day beginner full-body alternates biceps & triceps and avoids unassisted Pullups
    let fb = createInitialCoachState()
    fb.profile.experience = 'BEGINNER'
    fb = applyBriefUpdate(fb, {
      action: 'update_brief',
      split: 'full_body',
      daysPerWeek: 3,
      equipment: 'full_gym',
    })
    const fbSolved = solveWorkoutBrief(fb)
    expect(fbSolved.report.ok).toBe(true)
    const fbExercises = fbSolved.draft.workouts.flatMap((w) => w.exercises)
    const fbMuscles = fbExercises.flatMap((e) => catalogById.get(e.catalogId)?.primaryMuscles ?? [])
    expect(fbMuscles.includes('biceps')).toBe(true)
    expect(fbMuscles.includes('triceps')).toBe(true)
    expect(fbExercises.some((e) => e.catalogId === 'local:exercise:Pullups')).toBe(false)

    // 4. 4-day Upper/Lower trains both biceps and triceps across Upper A / Upper B
    let ul = createInitialCoachState()
    ul = applyBriefUpdate(ul, {
      action: 'update_brief',
      split: 'upper_lower',
      daysPerWeek: 4,
      equipment: 'full_gym',
    })
    const ulSolved = solveWorkoutBrief(ul)
    expect(ulSolved.report.ok).toBe(true)
    const ulMuscles = ulSolved.draft.workouts.flatMap((w) =>
      w.exercises.flatMap((e) => catalogById.get(e.catalogId)?.primaryMuscles ?? [])
    )
    expect(ulMuscles.includes('biceps')).toBe(true)
    expect(ulMuscles.includes('triceps')).toBe(true)

    // 5. Beginner full-body uses conservative starting volume (12-15 sets/session) and rotates pressing
    const fbFirstDaySets = fbSolved.draft.workouts[0].exercises.reduce((s, e) => s + e.sets.length, 0)
    expect(fbFirstDaySets).toBeGreaterThanOrEqual(12)
    expect(fbFirstDaySets).toBeLessThanOrEqual(15)
    const benchDays = fbSolved.draft.workouts.filter((w) =>
      w.exercises.some((e) => e.catalogId === 'local:exercise:Barbell_Bench_Press_-_Medium_Grip')
    ).length
    expect(benchDays).toBeLessThan(3)

    // 6. Compound lifts in slot 4+ still receive compound rest (>= 90s), not 60s isolation rest
    const ohp = ulSolved.draft.workouts[0].exercises.find(
      (e) => e.catalogId === 'local:exercise:Standing_Military_Press'
    )
    if (ohp) expect(ohp.guidance.restSeconds).toBeGreaterThanOrEqual(90)

    // 7. Upper day immediately preceding a Lower day avoids unsupported axial barbell rows
    const upperAIds = ulSolved.draft.workouts[0].exercises.map((e) => e.catalogId)
    expect(upperAIds).not.toContain('local:exercise:Bent_Over_Barbell_Row')

    // 8. Full-body Day B rotates chest to a compound press rather than dropping to an isolation fly
    const dayBChest = fbSolved.draft.workouts[1].exercises
      .map((e) => catalogById.get(e.catalogId))
      .filter((ex) => ex?.primaryMuscles.includes('chest'))
    expect(dayBChest.length).toBeGreaterThanOrEqual(1)
    expect(dayBChest.some((ex) => ex?.mechanic === 'COMPOUND')).toBe(true)
  })
})
