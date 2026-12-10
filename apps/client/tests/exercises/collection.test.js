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
