import { emptyTrainingPreferences } from '../../features/settings/trainingPreferences'
import { emptyCoachMemory, withCoachMemory } from '../../../../coach/src/memory'
import { runCoachV2Turn } from '../../../../coach/src/v2/coachLoop'
import { buildActPrompt } from '../../../../coach/src/v2/localCoachBrain'
import { filteredPool } from '../../../../coach/src/v2/workoutSolver'
import { createInitialCoachState } from '../../../../coach/src/v2/stateReducer'
import { exerciseCatalog } from '../../lib/exercises/catalog'

const defaults = () => ({
  trainingPreferences: {
    ...emptyTrainingPreferences(),
    place: 'Gym',
    experience: 'Beginner',
    goals: ['Build muscle'],
    duration: '45 min',
    days: ['Monday', 'Wednesday', 'Friday'],
  },
  coachMemory: emptyCoachMemory(),
})

const turn = (memory, action, state) => {
  const brain = { act: jest.fn(async () => action), narrate: async () => null }
  return runCoachV2Turn({
    message: 'Build a workout',
    memory,
    state,
    brain,
    isCurrentProfile: () => true,
    signal: new AbortController().signal,
  }).then((result) => ({ ...result, prompt: buildActPrompt(brain.act.mock.calls[0][0]) }))
}
const push = { action: 'update_brief', split: 'single', focus: 'push' }

test('applies preferences again in fresh and resumed chats without storing defaults in chat state', async () => {
  const memory = defaults()
  const first = await turn(memory, push)
  expect(first.response.kind).toBe('workout_draft')
  expect(first.prompt).toContain('Build muscle')
  expect(first.state.profile).toEqual({ equipment: 'unknown', limitations: [] })
  expect(first.state.brief.constraints).toEqual([])
  const changed = defaults()
  changed.trainingPreferences.equipment = ['Dumbbells']
  changed.coachMemory.limitations = ['High impact']
  for (const prior of [undefined, first.state]) {
    const next = await turn(changed, push, prior)
    expect(next.prompt).toContain('High impact')
    expect(next.response.kind).toBe('workout_draft')
    for (const exercise of next.response.workout.exercises) {
      expect(['DUMBBELL', 'BODY_ONLY']).toContain(
        exerciseCatalog.find((e) => e.id === exercise.catalogId).equipment
      )
    }
  }
  changed.coachMemory.enabled = false
  const off = await turn(changed, push, first.state)
  expect(off.response.kind).toBe('clarification')
  expect(off.prompt).not.toContain('High impact')
  expect(off.prompt).not.toContain('Build muscle')
})

test('explicit equipment, session length and day count win over defaults', async () => {
  const memory = defaults()
  memory.trainingPreferences.equipment = ['Bodyweight']
  const result = await turn(memory, {
    action: 'update_brief',
    split: 'upper_lower',
    daysPerWeek: 4,
    equipment: 'full_gym',
    maxMinutes: 60,
  })
  expect(result.response.workouts).toHaveLength(4)
  const effective = withCoachMemory(result.state, memory)
  expect(effective.profile.equipment).toBe('full_gym')
  expect(effective.brief.constraints).toEqual([{ kind: 'duration', scope: 'all', maxMinutes: 60 }])
  expect(memory.trainingPreferences.equipment).toEqual(['Bodyweight'])
  const routine = await turn(defaults(), { action: 'update_brief', split: 'ppl' })
  expect(routine.state.report.days.map((d) => d.weekday)).toEqual([0, 2, 4])
})

test('avoided exercises are filtered from plans and cannot be reintroduced by a draft edit', async () => {
  const memory = defaults()
  const first = await turn(memory, push)
  const id = first.response.workout.exercises[0].catalogId
  memory.coachMemory.avoided = [id]
  const second = await turn(memory, push)
  expect(second.response.workout.exercises.map((e) => e.catalogId)).not.toContain(id)
  const edit = await turn(
    memory,
    { action: 'edit_draft', op: 'add', exerciseQuery: id },
    second.state
  )
  expect(edit.response.kind).toBe('clarification')
})

test('limitation filters take precedence over preferred exercises', () => {
  const memory = defaults()
  memory.coachMemory.preferred = ['example']
  memory.coachMemory.limitations = ['Shoulder']
  const initial = createInitialCoachState()
  const effective = withCoachMemory(initial, memory)
  expect(effective.profile).toEqual({
    equipment: 'full_gym',
    experience: 'BEGINNER',
    preferred: ['example'],
    limitations: ['Shoulder'],
  })
  expect(
    filteredPool(effective, [
      {
        id: 'example',
        primaryMuscles: ['shoulders'],
        name: 'Overhead press',
        equipment: 'BARBELL',
      },
    ])
  ).toEqual([])
  expect(initial).toEqual(createInitialCoachState())
})

test('model echoes cannot replace saved gear and stale limitations in a resumed chat', async () => {
  const { createLocalCoachBrain } = require('../../../../coach/src/v2/localCoachBrain')
  const memory = defaults()
  memory.trainingPreferences.equipment = ['Dumbbells']
  memory.coachMemory.limitations = ['High impact']
  const signal = new AbortController().signal
  const brain = createLocalCoachBrain({
    signal,
    getSession: async () => ({
      appendUserMessage: async () => {},
      generate: async () => ({
        kind: 'final',
        content: { ...push, equipment: 'full_gym', limitations: ['high impact'] },
      }),
    }),
  })
  const input = { brain, signal, memory, isCurrentProfile: () => true }
  const result = await runCoachV2Turn({ ...input, message: 'Build a push workout' })
  expect(result.state.profile).toEqual({ equipment: 'unknown', limitations: [] })
  const override = await runCoachV2Turn({ ...input, message: 'Build a full gym push workout' })
  expect(override.state.profile.equipment).toBe('full_gym')
})

test('preferred exercises rank above similar options without changing the shared catalog', async () => {
  const preferred = 'local:exercise:Dumbbell_Floor_Press'
  const ids = (result) => result.response.workout.exercises.map((entry) => entry.catalogId)
  const memory = defaults()
  const before = ids(await turn(memory, push))
  memory.coachMemory.preferred = [preferred]
  expect(before).not.toContain(preferred)
  expect(ids(await turn(memory, push))).toContain(preferred)
  expect(ids(await turn(defaults(), push))).toEqual(before)
})
