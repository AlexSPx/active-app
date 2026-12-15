const { boundedCoachSession } = require('../../features/coach/session')
const { coachConversationContext } = require('../../features/coach/constrainedTurn')
const { planWorkout, defaultSelection, renderWorkout } = require('../../features/coach/workoutPlanner')

test('bounds the transcript using user messages and JSON replies', async () => {
  const reply = { kind: 'final', content: { text: 'ok' } }
  const native = {
    appendUserMessage: jest.fn(),
    generate: jest.fn(async () => reply),
    cancel: async () => {},
    dispose: async () => {},
  }
  const bounded = boundedCoachSession(native, 100)
  const request = { finalResponseSchema: { type: 'object' }, maxOutputTokens: 100, signal: new AbortController().signal }
  await bounded.session.appendUserMessage('hello')
  expect(native.appendUserMessage).toHaveBeenCalledWith('hello')
  expect(bounded.isFull()).toBe(false)
  expect(await bounded.session.generate(request)).toBe(reply)
  expect(bounded.isFull()).toBe(true)
  expect(await bounded.session.generate(request)).toMatchObject({ kind: 'failure', code: 'truncated' })
  expect(native.generate).toHaveBeenCalledTimes(1)
  expect(native.generate).toHaveBeenCalledWith(request)
})

test('does not charge failed turns or rejected appends and clears budget on reset', async () => {
  const reset = jest.fn(async () => {})
  const native = {
    appendSystemMessage: jest.fn(async () => {}),
    appendUserMessage: jest
      .fn()
      .mockRejectedValueOnce(new Error('disposed'))
      .mockResolvedValue(undefined),
    generate: jest
      .fn()
      .mockResolvedValueOnce({ kind: 'failure', code: 'cancelled', message: 'Cancelled.' })
      .mockResolvedValueOnce({ kind: 'final', content: { text: '💪 ok' } }),
    reset,
    cancel: async () => {},
    dispose: async () => {},
  }
  const bounded = boundedCoachSession(native, 100)
  const request = { finalResponseSchema: { type: 'object' }, maxOutputTokens: 100, signal: new AbortController().signal }

  await expect(bounded.session.appendUserMessage('x'.repeat(200))).rejects.toThrow('disposed')
  expect(bounded.isFull()).toBe(false)

  expect(await bounded.session.generate(request)).toMatchObject({ kind: 'failure', code: 'cancelled' })
  expect(bounded.isFull()).toBe(false)

  await bounded.session.appendUserMessage('hi 💪')
  expect(await bounded.session.generate(request)).toEqual({ kind: 'final', content: { text: '💪 ok' } })
  expect(bounded.isFull()).toBe(true)

  await bounded.session.reset()
  expect(reset).toHaveBeenCalledTimes(1)
  expect(bounded.isFull()).toBe(false)
})

test('coachConversationContext summarizes workout and routine drafts compactly', () => {
  const planned = planWorkout('Create a full-gym workout with 6 exercises, 3 sets of 8 reps.')
  expect(planned.kind).toBe('plan')
  const draft = renderWorkout(planned.plan, defaultSelection(planned.plan))
  const routine = {
    version: 1,
    kind: 'routine_draft',
    workouts: [
      { ...draft.workout, ref: 'workout-1', title: 'Day 1 — Push' },
      { ...draft.workout, ref: 'workout-2', title: 'Day 2 — Pull' },
      { ...draft.workout, ref: 'workout-3', title: 'Day 3 — Legs' },
    ],
    routine: {
      type: 'WEEKLY_COMPLETION',
      title: '3-day workout routine',
      workoutRefs: ['workout-1', 'workout-2', 'workout-3'],
    },
    assumptions: draft.assumptions,
  }
  const fullJsonSize = JSON.stringify(routine).length
  const context = coachConversationContext([
    { kind: 'user', text: 'Create a 3-day routine, full gym' },
    { kind: 'response', response: routine },
  ])
  expect(fullJsonSize).toBeGreaterThan(2000)
  expect(context.length).toBeLessThan(fullJsonSize / 3)
  expect(context).toContain('3-day workout routine')
  expect(context).toContain('Day 1 — Push')
  expect(context).not.toContain('catalogId')
  expect(context).not.toContain('assumptions')
})
