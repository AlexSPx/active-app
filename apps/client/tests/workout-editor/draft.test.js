const {
  toggleExerciseSelection,
  validateWorkoutData,
  parseWorkoutDuration,
  buildUpdateWorkoutRequest,
  apiWorkoutToEditableExercises,
  convertToCreateWorkoutRequest,
} = require('../../utils/workoutUtils')
const { useWorkoutStore } = require('../../features/workouts/stores/createWorkoutStore')
const { useEditWorkoutStore } = require('../../features/workouts/stores/editWorkoutStore')
const { moveWorkoutExercise } = require('../../features/workouts/workoutDraftUtils')

const squat = {
  id: 'squat',
  name: 'Squat',
  category: 'STRENGTH',
  sets: [{ weight: 60.5, reps: 8 }],
}
const run = {
  id: 'run',
  name: 'Run',
  category: 'CARDIO',
  sets: [{ weight: null, reps: null, durationSeconds: 900 }],
}

for (const [context, store] of [
  ['create', useWorkoutStore],
  ['edit', useEditWorkoutStore],
]) {
  test(`${context} picker changes stay pending until Done and restore original targets`, () => {
    store.getState().setExercises([squat])
    const original = store.getState().selectedExercises
    let pending = toggleExerciseSelection(original, run, original)
    pending = toggleExerciseSelection(pending, squat, original)
    pending = toggleExerciseSelection(pending, squat, original)
    expect(store.getState().selectedExercises).toEqual([squat]) // Cancel preserves the draft.
    expect(pending.find((exercise) => exercise.id === squat.id)).toBe(squat)
    store.getState().setExercises(pending) // Done applies all searches' selection.
    expect(store.getState().selectedExercises.map((exercise) => exercise.id)).toEqual([
      'run',
      'squat',
    ])
    expect(pending[0].sets).toEqual([{ reps: null, weight: null, durationSeconds: 0 }])
    store.getState().reset()
  })
}

test('saving requires a trimmed name, bounded notes, exercises, and finite valid targets', () => {
  expect(validateWorkoutData('  ', [squat])).toBeTruthy()
  expect(validateWorkoutData('x'.repeat(101), [squat])).toBeTruthy()
  expect(validateWorkoutData('Legs', [squat], 'x'.repeat(1001))).toBeTruthy()
  expect(validateWorkoutData('Legs', [])).toBeTruthy()
  expect(validateWorkoutData('Legs', [{ ...squat, sets: [] }])).toBeTruthy()
  for (const set of [
    { weight: null, reps: 8 },
    { weight: Infinity, reps: 8 },
    { weight: -1, reps: 8 },
    { weight: 0, reps: 0 },
    { weight: 0, reps: 1.5 },
  ]) {
    expect(validateWorkoutData('Legs', [{ ...squat, sets: [set] }])).toBeTruthy()
  }
  expect(validateWorkoutData('Legs', [{ ...squat, sets: [{ weight: 0, reps: 1 }] }])).toBeNull()
  expect(validateWorkoutData('Legs', [squat, run])).toBeNull()
})

test('incomplete target validation clears after the target is corrected', () => {
  const incomplete = { ...squat, sets: [{ weight: null, reps: 8 }] }
  expect(validateWorkoutData('Legs', [incomplete])).toBe(
    'All sets must have reps and weight in "Squat"'
  )
  expect(validateWorkoutData('Legs', [{ ...squat, sets: [{ weight: 60, reps: 8 }] }])).toBeNull()
})

test('cardio input supports minutes and seconds and rejects incomplete or invalid durations', () => {
  expect(parseWorkoutDuration('15:00')).toBe(900)
  expect(parseWorkoutDuration('90:30')).toBe(5430)
  for (const text of ['15:0', '0:60', 'abc', '-1:00', 'Infinity:00'])
    expect(parseWorkoutDuration(text)).toBeNull()
  for (const durationSeconds of [null, 0, Infinity, NaN, 1.5]) {
    expect(
      validateWorkoutData('Cardio', [
        { ...run, sets: [{ reps: null, weight: null, durationSeconds }] },
      ])
    ).toBeTruthy()
  }
})

test('updates preserve ordered strength targets and edited cardio duration', () => {
  const payload = buildUpdateWorkoutRequest({ exercises: [run, squat] })
  expect(payload.template.exercises).toEqual([
    { exerciseId: 'run', durationSeconds: [900], notes: undefined },
    { exerciseId: 'squat', weight: [60.5], reps: [8], notes: undefined },
  ])
})

test('exercise order controls move workouts in either direction and stay within bounds', () => {
  const exercises = [squat, run]
  expect(moveWorkoutExercise(exercises, 0, -1)).toBe(exercises)
  expect(moveWorkoutExercise(exercises, 0, 1)).toEqual([run, squat])
  expect(moveWorkoutExercise(exercises, 1, -1)).toEqual([run, squat])
  expect(moveWorkoutExercise(exercises, 1, 1)).toBe(exercises)
})

test.each([
  ['create', useWorkoutStore],
  ['edit', useEditWorkoutStore],
])('%s preserves a warm-up when saving and reopening a workout', (_name, store) => {
  store.getState().setExercises([squat])
  store.getState().addSetToExercise('squat', 'warmup')
  const [draft] = store.getState().selectedExercises
  expect(draft.sets[0].setType).toBe('warmup')
  store
    .getState()
    .updateExerciseSets('squat', [{ ...draft.sets[0], reps: 10, weight: 20 }, draft.sets[1]])

  const request = convertToCreateWorkoutRequest('Squat day', store.getState().selectedExercises)
  const [saved] = request.template.exercises
  expect(saved).toMatchObject({ reps: [10, 8], weight: [20, 60.5], warmupSetIndices: [0] })
  const [reopened] = apiWorkoutToEditableExercises({
    workoutTemplate: { exercises: [{ ...saved, category: 'STRENGTH' }] },
  })
  expect(reopened.sets).toEqual([
    { reps: 10, weight: 20, setType: 'warmup' },
    { reps: 8, weight: 60.5 },
  ])
})

test.each([
  ['create', useWorkoutStore],
  ['edit', useEditWorkoutStore],
])('%s saves and reopens a drop set with all its targets', (_name, store) => {
  store.getState().setExercises([squat])
  store.getState().addSetToExercise('squat', 'drop-set')
  const [draft] = store.getState().selectedExercises
  expect(draft.sets[1].dropEfforts).toEqual([{ weight: null, reps: null }])
  const dropEfforts = [
    { weight: 40, reps: 6 },
    { weight: 30, reps: 5 },
  ]
  store
    .getState()
    .updateExerciseSets('squat', [
      draft.sets[0],
      { ...draft.sets[1], reps: 8, weight: 50, dropEfforts },
    ])
  const exercises = store.getState().selectedExercises
  expect(validateWorkoutData('Squat day', exercises)).toBeNull()
  const [saved] = convertToCreateWorkoutRequest('Squat day', exercises).template.exercises
  expect(saved).toMatchObject({
    reps: [8, 8],
    weight: [60.5, 50],
    dropSets: [{ setIndex: 1, efforts: dropEfforts }],
  })
  const [reopened] = apiWorkoutToEditableExercises({
    workoutTemplate: { exercises: [{ ...saved, category: 'STRENGTH' }] },
  })
  expect(reopened.sets).toEqual([squat.sets[0], { reps: 8, weight: 50, dropEfforts }])
  store.getState().reset()
})

test('duplicate conversion preserves strength and cardio targets in their original order', () => {
  const original = {
    title: 'Upper body',
    notes: 'Keep the tempo steady.',
    workoutTemplate: {
      exercises: [
        {
          exerciseId: 'squat',
          exerciseTitle: 'Squat',
          notes: 'Pause at the bottom',
          category: 'STRENGTH',
          reps: [8, 6],
          weight: [60.5, 70],
          durationSeconds: [30, 45],
          primaryMuscles: ['quads'],
          secondaryMuscles: [],
        },
        {
          exerciseId: 'run',
          exerciseTitle: 'Run',
          category: 'CARDIO',
          durationSeconds: [600, 900],
          primaryMuscles: [],
          secondaryMuscles: [],
        },
      ],
    },
  }
  const editable = apiWorkoutToEditableExercises(original)
  const duplicate = convertToCreateWorkoutRequest('Upper body copy', editable, original.notes)
  expect(duplicate.title).toBe('Upper body copy')
  expect(duplicate.template.exercises).toEqual([
    {
      exerciseId: 'squat',
      reps: [8, 6],
      weight: [60.5, 70],
      durationSeconds: [30, 45],
      notes: 'Pause at the bottom',
    },
    { exerciseId: 'run', durationSeconds: [600, 900], notes: undefined },
  ])
})

test.each([
  ['create', useWorkoutStore],
  ['edit', useEditWorkoutStore],
])('%s store never removes the final set from an exercise', (_context, store) => {
  store.getState().reset()
  store.getState().setExercises([squat])
  store.getState().removeSetFromExercise('squat', 0)
  expect(store.getState().selectedExercises[0].sets).toHaveLength(1)

  store.getState().setExercises([{ ...squat, sets: [...squat.sets, { weight: 70, reps: 5 }] }])
  store.getState().removeSetFromExercise('squat', 0)
  expect(store.getState().selectedExercises[0].sets).toHaveLength(1)
  store.getState().removeSetFromExercise('squat', 0)
  expect(store.getState().selectedExercises[0].sets).toHaveLength(1)
  store.getState().reset()
})

test.each([
  [30, [30]],
  [
    [30, 60],
    [30, 60],
  ],
])('legacy and current cardio durations survive editing: %p', (durationSeconds, expected) => {
  const workout = {
    workoutTemplate: {
      exercises: [{ exerciseId: 'run', exerciseTitle: 'Run', category: 'CARDIO', durationSeconds }],
    },
  }
  const editable = apiWorkoutToEditableExercises(workout)
  expect(editable[0].sets.map((set) => set.durationSeconds)).toEqual(expected)
  expect(
    convertToCreateWorkoutRequest('Run', editable).template.exercises[0].durationSeconds
  ).toEqual(expected)
})

test('clearing workout notes sends an explicit null', () => {
  expect(buildUpdateWorkoutRequest({ notes: '' })).toEqual({ notes: null })
})

test('updating a timed coach exercise saves the edited duration and preserves its notes', () => {
  const workout = {
    workoutTemplate: {
      exercises: [
        {
          exerciseId: 'plank',
          exerciseTitle: 'Plank',
          category: 'STRENGTH',
          durationSeconds: [30],
          notes: 'Keep hips level',
          coachPrescription: { sets: [{ kind: 'timed', durationSeconds: 30 }] },
        },
      ],
    },
  }
  const exercises = apiWorkoutToEditableExercises(workout)
  exercises[0].sets[0].durationSeconds = 45
  expect(buildUpdateWorkoutRequest({ exercises }).template.exercises).toEqual([
    { exerciseId: 'plank', durationSeconds: [45], notes: 'Keep hips level' },
  ])
})

test('AMRAP keeps its set position and weight across a template round trip', () => {
  const exercise = { ...squat, sets: [...squat.sets, { amrap: true, reps: null, weight: 70 }] }
  expect(validateWorkoutData('Squat', [exercise])).toBeNull()
  const request = convertToCreateWorkoutRequest('Squat', [exercise])
  expect(request.template.exercises[0]).toMatchObject({
    amrapSetIndices: [1],
    reps: [8, 0],
    weight: [60.5, 70],
  })

  const [editable] = apiWorkoutToEditableExercises({
    workoutTemplate: { exercises: request.template.exercises },
  })
  expect(editable.sets).toEqual(exercise.sets)
})

test.each([useWorkoutStore, useEditWorkoutStore])(
  'adds an AMRAP draft set without a rep target',
  (store) => {
    store.getState().reset()
    store.getState().setExercises([squat])
    store.getState().addSetToExercise('squat', 'amrap')
    expect(store.getState().selectedExercises[0].sets).toEqual([
      ...squat.sets,
      { amrap: true, reps: null, weight: null },
    ])
    store.getState().reset()
  }
)
