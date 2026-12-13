const { z } = require('zod')
const { collection, filterCollection } = require('../../features/exercises/collection')
const { exerciseCatalog, exerciseCatalogById } = require('../../lib/data/exercises')
const artifact = require('../../lib/data/exercise-catalog.json')
const { exerciseSchema } = require('../../lib/schemas/api')

test('browses the entire offline catalog and finds a named movement with its instructions', () => {
  const all = filterCollection({ search: '', muscles: [], equipment: null })
  expect(all).toHaveLength(876)
  expect(all).toBe(collection)
  const result = filterCollection({
    search: '  BARBELL bench medium - incline ',
    muscles: ['chest'],
    equipment: 'BARBELL',
  })
  expect(result.map((exercise) => exercise.name)).toEqual([
    'Barbell Incline Bench Press - Medium Grip',
  ])
  expect(result[0].instructions[0]).toContain('incline bench')
})

test('searches friendly equipment and muscle names and intersects active filters', () => {
  const search = 'pushups bodyweight chest'
  expect(
    filterCollection({ search, muscles: ['chest'], equipment: 'BODY_ONLY' }).map(
      (exercise) => exercise.name
    )
  ).toEqual(['Pushups', 'Pushups (Close and Wide Hand Positions)'])
  expect(filterCollection({ search, muscles: ['quadriceps'], equipment: 'BODY_ONLY' })).toEqual([])
  expect(filterCollection({ search, muscles: ['chest'], equipment: 'BARBELL' })).toEqual([])
  expect(collection.find((exercise) => exercise.name === 'Pushups').equipment).toBe('BODY_ONLY')
})

test('validates the bundled exercise catalog schema and exposes O(1) ID lookup', () => {
  const parsed = z.array(exerciseSchema.extend({ sourceKey: z.string().min(1) })).parse(artifact)
  expect(parsed).toHaveLength(exerciseCatalog.length)
  for (const item of parsed) {
    expect(item.id).toBe(`local:exercise:${item.sourceKey}`)
    expect(exerciseCatalogById.get(item.id)?.name).toBe(item.name)
    expect(exerciseCatalogById.get(item.id)).not.toHaveProperty('sourceKey')
  }
})

const find = (search, recent = []) =>
  filterCollection({ search, recent, muscles: [], equipment: null })

test('exact names beat recent variants and name matches beat equipment matches', () => {
  const matches = find('barbell squat')
  expect(matches[0].name).toBe('Barbell Squat')
  expect(matches[1].name).toBe('Barbell Squat To A Bench')
  const variant = matches.find((x) => !x.name.toLowerCase().includes('barbell'))
  const ranked = find('Barbell-Squat', [variant.id])
  expect(ranked[0].name).toBe('Barbell Squat')
  expect(ranked.indexOf(variant)).toBeGreaterThan(
    ranked.findIndex((x) => x.name === 'Barbell Full Squat')
  )
})

test('aliases expose variations, with recency breaking ties only within a rank', () => {
  expect(find('RDL').map((x) => x.name)).toEqual([
    'Romanian Deadlift',
    'Romanian Deadlift from Deficit',
  ])
  expect(find('ohp').map((x) => x.name)).toContain('Standing Military Press')
  const presses = find('db press')
  expect(presses.map((x) => x.name)).toEqual(
    expect.arrayContaining(['Dumbbell Bench Press', 'Dumbbell Shoulder Press'])
  )
  const shoulder = presses.find((x) => x.name === 'Dumbbell Shoulder Press')
  expect(find('db press', [shoulder.id])[0]).toBe(shoulder)
  expect(filterCollection({ search: 'db press', equipment: 'BARBELL', muscles: [] })).toEqual([])
})
