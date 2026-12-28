const { boundedCoachSession } = require('../../../../coach/src/session')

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
