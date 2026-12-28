import {
  filterCoachCatalog,
  getCoachCatalog,
  resolveCatalogExercise,
} from '../../../../coach/src/v2/catalogPool'
import { exerciseCatalog } from '../../lib/exercises/catalog'

const fullGym = (focus) => filterCoachCatalog({ equipment: 'full_gym', focus })
const keys = (pool) => pool.map(({ sourceKey }) => sourceKey)

test('full gym opens the curated strength catalog across all workout splits', () => {
  const catalog = getCoachCatalog()
  expect(catalog.length).toBeGreaterThanOrEqual(250)
  expect(new Set(catalog.map(({ id }) => id)).size).toBe(catalog.length)
  expect(new Set(catalog.map(({ coachTier }) => coachTier))).toEqual(new Set(['core', 'extended']))
  expect(catalog.every(({ instructions, retired }) => !retired && instructions.length > 0)).toBe(
    true
  )
  expect(keys(catalog)).not.toContain('Barbell_Guillotine_Bench_Press')
  expect(keys(catalog)).not.toContain('Wide-Grip_Pulldown_Behind_The_Neck')
  expect(keys(catalog)).not.toContain('Prone_Manual_Hamstring')
  expect(keys(catalog)).not.toContain('Iron_Cross')
  expect(fullGym('full_body')).toEqual(catalog)

  const push = fullGym('push')
  const pull = fullGym('pull')
  const legs = fullGym('legs')
  expect(push.length).toBeGreaterThanOrEqual(40)
  expect(pull.length).toBeGreaterThanOrEqual(40)
  expect(legs.length).toBeGreaterThanOrEqual(40)
  expect(new Set(keys(fullGym('upper')))).toEqual(new Set([...keys(push), ...keys(pull)]))
  expect(fullGym('lower')).toEqual(legs)
  expect(keys(push)).toEqual(
    expect.arrayContaining([
      'Barbell_Bench_Press_-_Medium_Grip',
      'Incline_Dumbbell_Press',
      'Dips_-_Chest_Version',
      'Dumbbell_Flyes',
      'Cable_Crossover',
      'Standing_Military_Press',
      'Dumbbell_Shoulder_Press',
      'Side_Lateral_Raise',
      'Triceps_Pushdown',
      'EZ-Bar_Skullcrusher',
      'Cable_Rope_Overhead_Triceps_Extension',
    ])
  )
  expect(keys(legs)).toEqual(
    expect.arrayContaining([
      'Barbell_Squat',
      'Front_Barbell_Squat',
      'Leg_Press',
      'Split_Squat_with_Dumbbells',
      'Dumbbell_Lunges',
      'Romanian_Deadlift',
      'Barbell_Deadlift',
      'Barbell_Hip_Thrust',
      'Lying_Leg_Curls',
      'Leg_Extensions',
      'Seated_Calf_Raise',
      'Standing_Calf_Raises',
    ])
  )
})

test('pull day has varied back compounds, curls, and rear-delt and trap work', () => {
  const pull = fullGym('pull')
  const back = pull.filter(
    ({ movementPattern, primaryMuscles, effectiveMechanic }) =>
      ['horizontal_pull', 'vertical_pull'].includes(movementPattern) &&
      primaryMuscles.some((muscle) => ['lats', 'middle back'].includes(muscle)) &&
      effectiveMechanic === 'COMPOUND'
  )
  expect(back.length).toBeGreaterThanOrEqual(12)
  expect(keys(back)).toEqual(
    expect.arrayContaining([
      'Pullups',
      'Chin-Up',
      'Wide-Grip_Lat_Pulldown',
      'Bent_Over_Barbell_Row',
      'One-Arm_Dumbbell_Row',
      'Seated_Cable_Rows',
      'T-Bar_Row_with_Handle',
      'Dumbbell_Incline_Row',
      'Lying_T-Bar_Row',
    ])
  )
  const biceps = pull.filter(
    ({ movementPattern, primaryMuscles, role }) =>
      movementPattern === 'arm_flexion' && primaryMuscles.includes('biceps') && role === 'isolation'
  )
  expect(biceps.length).toBeGreaterThanOrEqual(8)
  expect(keys(biceps)).toEqual(
    expect.arrayContaining([
      'Barbell_Curl',
      'EZ-Bar_Curl',
      'Dumbbell_Bicep_Curl',
      'Hammer_Curls',
      'Incline_Dumbbell_Curl',
      'Standing_Biceps_Cable_Curl',
      'Preacher_Curl',
      'Cable_Preacher_Curl',
    ])
  )
  expect(keys(pull)).toEqual(
    expect.arrayContaining(['Face_Pull', 'Reverse_Machine_Flyes', 'Dumbbell_Shrug'])
  )
  expect(keys(pull)).not.toContain('Side_Lateral_Raise')
  expect(keys(pull)).not.toContain('Barbell_Deadlift')
})

test('restricted inventory requires reviewed setup and the actual support equipment', () => {
  const gym = fullGym()
  expect(gym.filter(({ homeSetupReviewed }) => !homeSetupReviewed).length).toBeGreaterThan(100)
  for (const exercise of gym) {
    expect(exercise.homeSetupReviewed).toBe(exercise.setupReviewStatus === 'reviewed')
  }
  expect(keys(gym)).toEqual(
    expect.arrayContaining(['Dumbbell_Shoulder_Press', 'Pullups', 'Dips_-_Chest_Version'])
  )

  const bodyweight = filterCoachCatalog({ equipment: 'bodyweight' })
  expect(bodyweight.length).toBeGreaterThanOrEqual(10)
  expect(
    bodyweight.every((exercise) => exercise.homeSetupReviewed && exercise.equipment === 'BODY_ONLY')
  ).toBe(true)
  expect(keys(bodyweight)).toEqual(expect.arrayContaining(['Pushups', 'Bodyweight_Squat', 'Plank']))
  for (const key of ['Pullups', 'Dips_-_Triceps_Version', 'Flutter_Kicks', '3_4_Sit-Up']) {
    expect(keys(bodyweight)).not.toContain(key)
  }

  const dumbbells = keys(filterCoachCatalog({ equipment: ['DUMBBELL'] }))
  expect(dumbbells).toEqual(
    expect.arrayContaining([
      'Dumbbell_Floor_Press',
      'Standing_Concentration_Curl',
      'Bent_Over_Two-Dumbbell_Row',
      'Dumbbell_Squat',
    ])
  )
  for (const key of ['Dumbbell_Bench_Press', 'Incline_Dumbbell_Press', 'Dumbbell_Incline_Row']) {
    expect(dumbbells).not.toContain(key)
  }
  const flatBench = keys(filterCoachCatalog({ equipment: ['DUMBBELL', 'BENCH'] }))
  expect(flatBench).toContain('Dumbbell_Bench_Press')
  expect(flatBench).not.toContain('Incline_Dumbbell_Press')
  expect(keys(filterCoachCatalog({ equipment: ['DUMBBELL', 'INCLINE_BENCH'] }))).toContain(
    'Incline_Dumbbell_Press'
  )

  expect(keys(filterCoachCatalog({ equipment: ['BARBELL', 'WEIGHT_PLATES'] }))).not.toContain(
    'Barbell_Squat'
  )
  expect(keys(filterCoachCatalog({ equipment: ['BARBELL', 'SQUAT_RACK'] }))).not.toContain(
    'Barbell_Squat'
  )
  expect(
    keys(filterCoachCatalog({ equipment: ['BARBELL', 'WEIGHT_PLATES', 'SQUAT_RACK'] }))
  ).toContain('Barbell_Squat')
  expect(keys(filterCoachCatalog({ equipment: ['BANDS', 'BENCH'] }))).not.toContain(
    'Seated_Band_Hamstring_Curl'
  )
  expect(keys(filterCoachCatalog({ equipment: ['BANDS', 'BENCH', 'LOW_BAND_ANCHOR'] }))).toContain(
    'Seated_Band_Hamstring_Curl'
  )
})

test('curated movement and mechanic correct source labels without changing the catalog', () => {
  const raw = exerciseCatalog.find(({ sourceKey }) => sourceKey === '3_4_Sit-Up')
  const corrected = getCoachCatalog().find(({ id }) => id === raw.id)
  expect(raw).toMatchObject({ mechanic: 'COMPOUND', force: 'PULL' })
  expect(corrected).toMatchObject({
    movementPattern: 'core',
    effectiveMechanic: 'ISOLATION',
    role: 'isolation',
    contraindications: expect.arrayContaining(['spinal_flexion']),
  })
  expect(keys(fullGym('pull'))).not.toContain(raw.sourceKey)
  expect(
    getCoachCatalog().find(({ sourceKey }) => sourceKey === 'Alternating_Kettlebell_Row')
  ).toMatchObject({ movementPattern: 'horizontal_pull', effectiveMechanic: 'COMPOUND' })
})

test('applies catalog ID exclusions, contraindications, and exercise level together', () => {
  const exclusions = ['overhead', 'wrist_extension', 'knee_flexion', 'spinal_flexion']
  const pressId = 'local:exercise:Barbell_Bench_Press_-_Medium_Grip'
  const pool = filterCoachCatalog({
    equipment: 'full_gym',
    focus: 'full_body',
    level: 'BEGINNER',
    excludeContraindications: exclusions,
    excludeIds: [pressId],
  })
  expect(
    pool.every(
      ({ level, contraindications, id }) =>
        level === 'BEGINNER' &&
        !contraindications.some((tag) => exclusions.includes(tag)) &&
        id !== pressId
    )
  ).toBe(true)
  expect(keys(pool)).toContain('Plank')
  expect(keys(pool)).toContain('Dumbbell_Bench_Press')
  for (const key of [
    'Standing_Military_Press',
    'Pullups',
    'Pushups',
    'Barbell_Squat',
    '3_4_Sit-Up',
    'Single-Arm_Push-Up',
  ]) {
    expect(keys(pool)).not.toContain(key)
  }
})

test.each([
  ['local:exercise:Romanian_Deadlift', 'Romanian_Deadlift'],
  ['Romanian Deadlift', 'Romanian_Deadlift'],
  ['RDL', 'Romanian_Deadlift'],
  ['  BARBELL ROW ', 'Bent_Over_Barbell_Row'],
  ['chest-supported DB rows', 'Dumbbell_Incline_Row'],
  ['pull-ups', 'Pullups'],
  ['DUMBBEL BENCH PRESS', 'Dumbbell_Bench_Press'],
  ['bnech press', 'Barbell_Bench_Press_-_Medium_Grip'],
])('resolves %s to %s', (query, sourceKey) => {
  expect(resolveCatalogExercise(query)).toMatchObject({ kind: 'match', exercise: { sourceKey } })
})

test('resolution preserves ambiguity and never falls back to an ineligible exercise', () => {
  const row = resolveCatalogExercise('row', fullGym('pull'))
  expect(row.kind).toBe('ambiguous')
  expect(keys(row.choices)).toEqual(
    expect.arrayContaining(['Bent_Over_Barbell_Row', 'Dumbbell_Incline_Row'])
  )
  expect(resolveCatalogExercise('arnold dumbbell')).toMatchObject({
    kind: 'none',
    suggestions: [{ sourceKey: 'Arnold_Dumbbell_Press' }],
  })
  expect(
    resolveCatalogExercise('dumbbell bench press', filterCoachCatalog({ equipment: ['DUMBBELL'] }))
  ).toEqual({ kind: 'none', suggestions: [] })
  expect(resolveCatalogExercise('wide grip pulldown behind the neck')).toEqual({
    kind: 'none',
    suggestions: [],
  })
  expect(resolveCatalogExercise('barbell bench press 2')).toEqual({ kind: 'none', suggestions: [] })
  expect(resolveCatalogExercise('!!!')).toEqual({ kind: 'none', suggestions: [] })
})
