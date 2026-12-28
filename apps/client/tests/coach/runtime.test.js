jest.mock('llama.rn', () => ({ initLlama: jest.fn(), releaseAllLlama: jest.fn().mockResolvedValue(undefined) }))
const { createLlamaSession } = require('../../../../coach/src/runtime/llamaRuntime.native')
const request = () => ({
  finalResponseSchema: { type: 'object' },
  maxOutputTokens: 100,
  signal: new AbortController().signal,
})
const context = (options) => ({
  getFormattedChat: jest
    .fn()
    .mockResolvedValue({ type: 'jinja', prompt: 'formatted', has_media: false }),
  tokenize: jest.fn().mockResolvedValue({ tokens: [1], has_media: false }),
  ...options,
})
const result = (value) => ({
  content: '',
  text: '',
  interrupted: false,
  truncated: false,
  stopped_limit: 0,
  context_full: false,
  ...value,
})

test('keeps JSON replies in the native conversation transcript', async () => {
  const completion = jest
    .fn()
    .mockResolvedValueOnce(result({ content: '{"intent":"history_question"}' }))
    .mockResolvedValueOnce(result({ text: '{"type":"sessions"}' }))
  const native = context({ completion, stopCompletion: jest.fn(), release: jest.fn() })
  const session = createLlamaSession(native)
  await session.appendUserMessage('Classify the request')
  expect(await session.generate(request())).toEqual({
    kind: 'final',
    content: { intent: 'history_question' },
  })
  await session.appendUserMessage('Extract the history query')
  expect(await session.generate(request())).toEqual({
    kind: 'final',
    content: { type: 'sessions' },
  })
  expect(native.getFormattedChat.mock.calls[1][0]).toEqual([
    { role: 'system', content: require('../../../../coach/src/prompts').coachInstructions },
    { role: 'user', content: 'Classify the request' },
    { role: 'assistant', content: '{"intent":"history_question"}' },
    { role: 'user', content: 'Extract the history query' },
  ])
})

test('rejects truncated output and reports malformed final content', async () => {
  const completion = jest
    .fn()
    .mockResolvedValueOnce(result({ stopped_limit: 1 }))
    .mockResolvedValueOnce(result({ content: '{' }))
  const session = createLlamaSession(
    context({ completion, stopCompletion: jest.fn(), release: jest.fn() })
  )
  expect((await session.generate(request())).code).toBe('truncated')
  expect(await session.generate(request())).toEqual({ kind: 'invalid_final' })
})

test('schema-only turns use pure content formatting and eager JSON schema sampling', async () => {
  const native = context({
    completion: jest.fn().mockResolvedValue(result({ content: '{"intent":"coach_qa"}' })),
    stopCompletion: jest.fn(),
    release: jest.fn(),
  })
  const schema = { type: 'object', properties: { intent: { const: 'coach_qa' } }, required: ['intent'] }
  const session = createLlamaSession(native)
  expect(await session.generate({ ...request(), finalResponseSchema: schema }))
    .toEqual({ kind: 'final', content: { intent: 'coach_qa' } })
  expect(native.getFormattedChat.mock.calls[0][2]).toMatchObject({
    force_pure_content: true,
    enable_thinking: false,
    response_format: { type: 'json_schema', json_schema: { schema } },
  })
  expect(native.completion.mock.calls[0][0]).toMatchObject({
    response_format: { type: 'json_schema', json_schema: { schema } },
  })
  expect(native.completion.mock.calls[0][0].grammar).toBeUndefined()
  expect(native.completion.mock.calls[0][0].grammar_lazy).toBeUndefined()
})

test.each(['getFormattedChat', 'tokenize', 'completion'])(
  'returns a runtime error when native %s rejects',
  async stage => {
    const native = context({
      completion: jest.fn().mockResolvedValue(result({ content: '{}' })),
      stopCompletion: jest.fn(),
      release: jest.fn(),
      [stage]: jest.fn().mockRejectedValue(new Error('Native test failure')),
    })
    const session = createLlamaSession(native)
    expect(await session.generate(request())).toEqual({
      kind: 'failure',
      code: 'runtime_error',
      message: 'Local inference failed.',
    })
  },
)

test('cancels and waits for inference before releasing the context', async () => {
  let finish
  let started
  const completionStarted = new Promise((resolve) => {
    started = resolve
  })
  const completion = jest.fn(
    () =>
      new Promise((resolve) => {
        finish = resolve
        started()
      })
  )
  const release = jest.fn()
  const stopCompletion = jest.fn().mockResolvedValue(undefined)
  const session = createLlamaSession(context({ completion, stopCompletion, release }))
  const generation = session.generate(request())
  await completionStarted
  const disposal = session.dispose()
  expect(release).not.toHaveBeenCalled()
  finish(result({ content: '{}' }))
  expect((await generation).code).toBe('cancelled')
  await disposal
  expect(stopCompletion).toHaveBeenCalledTimes(1)
  expect(release).toHaveBeenCalledTimes(1)
})

test('refuses a prompt that exceeds native context including reserved output', async () => {
  const completion = jest.fn()
  const session = createLlamaSession(
    context({
      completion,
      stopCompletion: jest.fn(),
      release: jest.fn(),
      tokenize: jest.fn().mockResolvedValue({ tokens: Array(4000).fill(1), has_media: false }),
    })
  )
  expect(await session.generate(request())).toMatchObject({ kind: 'failure', code: 'truncated' })
  expect(completion).not.toHaveBeenCalled()
})

test('cancellation during formatting never starts native completion', async () => {
  let resume, started
  const entered = new Promise((resolve) => {
    started = resolve
  })
  const formatted = new Promise((resolve) => {
    resume = resolve
  })
  const completion = jest.fn()
  const native = context({
    getFormattedChat: jest.fn(() => {
      started()
      return formatted
    }),
    completion,
    stopCompletion: jest.fn(),
    release: jest.fn(),
  })
  const session = createLlamaSession(native)
  const abort = new AbortController()
  const pending = session.generate({ ...request(), signal: abort.signal })
  await entered
  abort.abort()
  resume({ type: 'jinja', prompt: 'p', has_media: false })
  expect(await pending).toMatchObject({ kind: 'failure', code: 'cancelled' })
  expect(completion).not.toHaveBeenCalled()
  expect(native.stopCompletion).not.toHaveBeenCalled()
})

test('initializes llama contexts with single-sequence memory settings and skips aborted loads', async () => {
  let runtime
  jest.isolateModules(() => { runtime = require('../../../../coach/src/runtime/llamaRuntime.native') })
  const { initLlama } = require('llama.rn')
  let finishRelease
  const release = jest.fn(() => new Promise((resolve) => { finishRelease = resolve }))
  initLlama.mockReset().mockResolvedValue(context({ release }))
  const artifact = { verified: true, path: 'file:///model.gguf', sha256: 'a'.repeat(64), byteSize: 1 }

  const preAborted = new AbortController()
  preAborted.abort()
  expect(await runtime.llamaCoachRuntime.load(artifact, { signal: preAborted.signal }))
    .toMatchObject({ kind: 'failure', code: 'cancelled' })
  expect(initLlama).not.toHaveBeenCalled()

  const loaded = await runtime.llamaCoachRuntime.load(artifact)
  expect(loaded.kind).toBe('ready')
  expect(initLlama).toHaveBeenCalledWith(expect.objectContaining({
    model: artifact.path,
    n_batch: 512,
    n_ubatch: 256,
    n_parallel: 1,
    ctx_shift: false,
    use_mmap: true,
    use_mlock: false,
    n_gpu_layers: 0,
    state_cache_budget_mb: 32,
    state_cache_max_checkpoints: 2,
  }))

  const disposing = loaded.session.dispose()
  const queuedAbort = new AbortController()
  const queued = runtime.llamaCoachRuntime.load(artifact, { signal: queuedAbort.signal })
  queuedAbort.abort()
  finishRelease()
  await disposing
  expect(await queued).toMatchObject({ kind: 'failure', code: 'cancelled' })
  expect(initLlama).toHaveBeenCalledTimes(1)
})

test('session reset clears transcript and native KV cache while keeping prompt timestamp stable per session', async () => {
  const clearCache = jest.fn().mockResolvedValue(undefined)
  const completion = jest.fn().mockResolvedValue(result({ content: '{"ok":true}' }))
  const native = context({ completion, stopCompletion: jest.fn(), release: jest.fn(), clearCache })
  const nowSpy = jest.spyOn(Date, 'now')
  nowSpy.mockReturnValueOnce(1000).mockReturnValueOnce(2000).mockReturnValueOnce(3000)
  try {
    const session = createLlamaSession(native)
    await session.appendUserMessage('Turn 1')
    expect(await session.generate(request())).toEqual({ kind: 'final', content: { ok: true } })
    await session.appendUserMessage('Turn 2')
    expect(await session.generate(request())).toEqual({ kind: 'final', content: { ok: true } })
    expect(native.getFormattedChat.mock.calls[0][2].now).toBe(1000)
    expect(native.getFormattedChat.mock.calls[1][2].now).toBe(1000)

    await session.reset()
    expect(clearCache).toHaveBeenCalledWith(false)
    await session.appendUserMessage('Fresh turn')
    expect(await session.generate(request())).toEqual({ kind: 'final', content: { ok: true } })
    expect(native.getFormattedChat.mock.calls[2][0]).toEqual([
      { role: 'system', content: require('../../../../coach/src/prompts').coachInstructions },
      { role: 'user', content: 'Fresh turn' },
    ])
    expect(native.getFormattedChat.mock.calls[2][2].now).toBe(2000)
  } finally {
    nowSpy.mockRestore()
  }
})

test('applies the JSON schema to output after the rendered assistant prefix', async () => {
  const formatted = {
    type: 'jinja',
    prompt: 'formatted assistant prefix',
    has_media: false,
    chat_format: 7,
    generation_prompt: 'assistant',
    chat_parser: 'parser',
  }
  const native = context({
    getFormattedChat: jest.fn(async () => formatted),
    completion: jest.fn(async (params) => {
      if (params.messages || params.generation_prompt || params.chat_parser)
        throw new Error('The schema must start with generated JSON.')
      return result({ text: '{"intent":"create_workout"}' })
    }),
    stopCompletion: jest.fn(),
    release: jest.fn(),
  })
  expect(await createLlamaSession(native).generate(request())).toEqual({
    kind: 'final',
    content: { intent: 'create_workout' },
  })
  expect(native.tokenize).toHaveBeenCalledWith(formatted.prompt)
  expect(native.completion.mock.calls[0][0]).toMatchObject({
    prompt: formatted.prompt,
    response_format: { type: 'json_schema', json_schema: { schema: { type: 'object' } } },
  })
})

test('invalid artifact does not claim a native context', async () => {
  let runtime
  jest.isolateModules(() => { runtime = require('../../../../coach/src/runtime/llamaRuntime.native') })
  const { initLlama } = require('llama.rn')
  initLlama.mockReset()
  expect(await runtime.llamaCoachRuntime.load({ verified: false, path: '', sha256: '', byteSize: 0 }))
    .toMatchObject({ kind: 'failure', code: 'invalid_artifact' })
  expect(initLlama).not.toHaveBeenCalled()
})

test('loads the verified adapter only for the dedicated model and checks it attached', async () => {
  const { initLlama, releaseAllLlama } = require('llama.rn')
  let runtime
  jest.isolateModules(() => { runtime = require('../../../../coach/src/runtime/llamaRuntime.native') })
  const artifact = { verified: true, path: 'file:///model.gguf', sha256: 'a'.repeat(64), byteSize: 1 }
  const adapter = { ...artifact, path: 'file:///adapter.gguf', sha256: 'b'.repeat(64) }
  const settings = { contextTokens: 4096, temperature: 0.2 }
  const getLoadedLoraAdapters = jest.fn()
    .mockResolvedValueOnce([{ path: '/adapter.gguf' }])
    .mockResolvedValueOnce([])
  initLlama.mockReset().mockResolvedValue(context({ getLoadedLoraAdapters, release: async () => {} }))
  releaseAllLlama.mockClear()

  expect(await runtime.llamaCoachRuntime.load(artifact, {
    adapter: { ...adapter, verified: false },
    settings,
  })).toMatchObject({ kind: 'failure', code: 'invalid_artifact' })
  expect(initLlama).not.toHaveBeenCalled()
  const loaded = await runtime.llamaCoachRuntime.load(artifact, { adapter, settings })
  expect(loaded.kind).toBe('ready')
  expect(initLlama).toHaveBeenLastCalledWith(expect.objectContaining({
    model: artifact.path,
    lora: adapter.path,
  }))
  await loaded.session.dispose()

  expect(await runtime.llamaCoachRuntime.load(artifact, { adapter, settings }))
    .toMatchObject({ kind: 'failure', code: 'runtime_error' })
  expect(releaseAllLlama).toHaveBeenCalledTimes(1)

  const general = await runtime.llamaCoachRuntime.load(artifact)
  expect(initLlama.mock.lastCall[0]).not.toHaveProperty('lora')
  await general.session.dispose()
})

test('waits for release before starting another context', async () => {
  const { initLlama } = require('llama.rn')
  const { llamaCoachRuntime } = require('../../../../coach/src/runtime/llamaRuntime.native')
  let finishRelease
  const release = jest.fn(
    () =>
      new Promise((resolve) => {
        finishRelease = resolve
      })
  )
  initLlama
    .mockReset()
    .mockResolvedValueOnce(context({ release }))
    .mockResolvedValueOnce(context({ release: async () => {} }))
  const artifact = { verified: true, path: 'model', sha256: 'a'.repeat(64), byteSize: 1 }
  const first = await llamaCoachRuntime.load(artifact)
  const disposing = first.session.dispose()
  const second = llamaCoachRuntime.load(artifact)
  await Promise.resolve()
  expect(initLlama).toHaveBeenCalledTimes(1)
  finishRelease()
  await disposing
  const loaded = await second
  expect(initLlama).toHaveBeenCalledTimes(2)
  await loaded.session.dispose()
})

test('repeated production disposal releases only its own claim', async () => {
  const { initLlama } = require('llama.rn')
  const { llamaCoachRuntime } = require('../../../../coach/src/runtime/llamaRuntime.native')
  let finishRelease
  const releaseA = jest.fn(() => new Promise((resolve) => { finishRelease = resolve }))
  const releaseB = jest.fn().mockResolvedValue(undefined)
  initLlama.mockReset().mockResolvedValueOnce(context({ release: releaseA })).mockResolvedValueOnce(context({ release: releaseB }))
  const artifact = { verified: true, path: 'model', sha256: 'a'.repeat(64), byteSize: 1 }
  const a = await llamaCoachRuntime.load(artifact)
  const first = a.session.dispose()
  expect(a.session.dispose()).toBe(first)
  finishRelease()
  await first
  expect(a.session.dispose()).toBe(first)
  await a.session.dispose()
  const b = await llamaCoachRuntime.load(artifact)
  expect(releaseA).toHaveBeenCalledTimes(1)
  await b.session.dispose()
  expect(releaseB).toHaveBeenCalledTimes(1)
})

test('repeated failed production disposal keeps its claim', async () => {
  let runtime
  jest.isolateModules(() => { runtime = require('../../../../coach/src/runtime/llamaRuntime.native') })
  const { initLlama } = require('llama.rn')
  const release = jest.fn().mockRejectedValue(new Error('release failed'))
  initLlama.mockReset().mockResolvedValue(context({ release }))
  const artifact = { verified: true, path: 'model', sha256: 'a'.repeat(64), byteSize: 1 }
  const loaded = await runtime.llamaCoachRuntime.load(artifact)
  const disposal = loaded.session.dispose()
  expect(loaded.session.dispose()).toBe(disposal)
  await expect(disposal).rejects.toThrow('release failed')
  await expect(loaded.session.dispose()).rejects.toThrow('release failed')
  expect(release).toHaveBeenCalledTimes(1)
  expect(await runtime.llamaCoachRuntime.load(artifact)).toMatchObject({ kind: 'failure', code: 'runtime_error' })
  expect(initLlama).toHaveBeenCalledTimes(1)
})

test('queued loads fail after native release rejects without starting another context', async () => {
  let runtime
  jest.isolateModules(() => { runtime = require('../../../../coach/src/runtime/llamaRuntime.native') })
  const { initLlama } = require('llama.rn')
  let rejectRelease
  initLlama.mockReset().mockResolvedValue(context({ release: () => new Promise((_, reject) => { rejectRelease = reject }) }))
  const artifact = { verified: true, path: 'model', sha256: 'a'.repeat(64), byteSize: 1 }
  const first = await runtime.llamaCoachRuntime.load(artifact)
  const disposal = first.session.dispose()
  const queued = runtime.llamaCoachRuntime.load(artifact)
  rejectRelease(new Error('native release failed'))
  await expect(disposal).rejects.toThrow('native release failed')
  expect(await queued).toMatchObject({ kind: 'failure', code: 'runtime_error' })
  expect(initLlama).toHaveBeenCalledTimes(1)
})

test('failed initialization cleanup blocks queued contexts and fails closed if cleanup rejects', async () => {
  let runtime
  jest.isolateModules(() => { runtime = require('../../../../coach/src/runtime/llamaRuntime.native') })
  const { initLlama, releaseAllLlama } = require('llama.rn')
  let rejectCleanup
  initLlama.mockReset().mockRejectedValue(new Error('load failed'))
  releaseAllLlama.mockReset().mockImplementationOnce(() => new Promise((_, reject) => { rejectCleanup = reject }))
  const artifact = { verified: true, path: 'model', sha256: 'a'.repeat(64), byteSize: 1 }
  const first = runtime.llamaCoachRuntime.load(artifact)
  await Promise.resolve()
  await Promise.resolve()
  const queued = runtime.llamaCoachRuntime.load(artifact)
  expect(initLlama).toHaveBeenCalledTimes(1)
  rejectCleanup(new Error('cleanup failed'))
  expect(await first).toMatchObject({ kind: 'failure', code: 'runtime_error' })
  expect(await queued).toMatchObject({ kind: 'failure', code: 'runtime_error' })
  expect(initLlama).toHaveBeenCalledTimes(1)
  releaseAllLlama.mockReset().mockResolvedValue(undefined)
})

test('production cancellation followed by initialization failure permits retry', async () => {
  const { initLlama } = require('llama.rn')
  let runtime
  jest.isolateModules(() => { runtime = require('../../../../coach/src/runtime/llamaRuntime.native') })
  const { llamaCoachRuntime } = runtime
  let finish, started
  const entered = new Promise((resolve) => { started = resolve })
  const release = jest.fn().mockResolvedValue(undefined)
  initLlama.mockReset()
    .mockResolvedValueOnce(context({
      completion: jest.fn(() => new Promise((resolve) => { finish = resolve; started() })),
      stopCompletion: jest.fn().mockResolvedValue(undefined), release,
    }))
    .mockRejectedValueOnce(new Error('load failed'))
    .mockResolvedValueOnce(context({ release: jest.fn().mockResolvedValue(undefined) }))
  const artifact = { verified: true, path: 'model', sha256: 'a'.repeat(64), byteSize: 1 }
  const a = await llamaCoachRuntime.load(artifact)
  const generation = a.session.generate(request())
  await entered
  const disposal = a.session.dispose()
  const queued = llamaCoachRuntime.load(artifact)
  finish(result({ content: '{}' }))
  expect((await generation).code).toBe('cancelled')
  await disposal
  expect(await queued).toMatchObject({ kind: 'failure', code: 'runtime_error' })
  const retry = await llamaCoachRuntime.load(artifact)
  expect(retry.kind).toBe('ready')
  expect(initLlama).toHaveBeenCalledTimes(3)
  await retry.session.dispose()
  expect(release).toHaveBeenCalledTimes(1)
})

test('passes the actual final response union to the native formatter', async () => {
  const schema = require('../../../../coach/src/contracts').coachResponseJsonSchema()
  const native = context({
    completion: jest.fn().mockResolvedValue(result({ content: '{"version":1,"kind":"cannot_fulfill","reason":"Unavailable"}' })),
    stopCompletion: jest.fn(),
    release: jest.fn(),
  })
  const session = createLlamaSession(native)
  await session.appendUserMessage('Help')
  await session.generate({ ...request(), finalResponseSchema: schema })
  expect(schema.oneOf.length).toBeGreaterThan(1)
  expect(native.getFormattedChat.mock.calls[0][2].response_format.json_schema.schema).toEqual(schema)
  expect(native.completion.mock.calls[0][0].response_format.json_schema.schema).toEqual(schema)
})

describe('native operation deadlines', () => {
  const artifact = { verified: true, path: 'model', sha256: 'a'.repeat(64), byteSize: 1 }
  const deferred = () => {
    let resolve, reject
    const promise = new Promise((yes, no) => { resolve = yes; reject = no })
    return { promise, resolve, reject }
  }
  const fresh = () => {
    let runtime
    jest.isolateModules(() => { runtime = require('../../../../coach/src/runtime/llamaRuntime.native') })
    return runtime
  }
  const advance = async () => { await jest.advanceTimersByTimeAsync(120_000) }
  beforeEach(() => { jest.useFakeTimers(); require('llama.rn').releaseAllLlama.mockReset().mockResolvedValue(undefined) })
  afterEach(() => { jest.clearAllTimers(); jest.useRealTimers() })

  test.each(['resolve', 'reject'])('stalled initialization drains queued loads and handles late %s', async (settle) => {
    const runtime = fresh()
    const init = deferred()
    const release = jest.fn().mockResolvedValue(undefined)
    const { initLlama, releaseAllLlama } = require('llama.rn')
    initLlama.mockReset().mockReturnValue(init.promise)
    const first = runtime.llamaCoachRuntime.load(artifact)
    const queued = runtime.llamaCoachRuntime.load(artifact)
    await advance()
    expect(await first).toMatchObject({ kind: 'failure', code: 'runtime_error', message: expect.stringMatching(/Restart/) })
    expect(await queued).toMatchObject({ kind: 'failure', code: 'runtime_error' })
    expect(releaseAllLlama).not.toHaveBeenCalled()
    if (settle === 'resolve') init.resolve(context({ release }))
    else init.reject(new Error('late failure'))
    await Promise.resolve(); await Promise.resolve(); await Promise.resolve()
    expect(settle === 'resolve' ? release : releaseAllLlama).toHaveBeenCalledTimes(1)
    expect(await runtime.llamaCoachRuntime.load(artifact)).toMatchObject({ kind: 'failure', code: 'runtime_error' })
    expect(initLlama).toHaveBeenCalledTimes(1)
  })

  test('stalled failed-init cleanup prevents another init', async () => {
    const runtime = fresh()
    const { initLlama, releaseAllLlama } = require('llama.rn')
    const cleanup = deferred()
    initLlama.mockReset().mockRejectedValue(new Error('init'))
    releaseAllLlama.mockReturnValue(cleanup.promise)
    const first = runtime.llamaCoachRuntime.load(artifact)
    await Promise.resolve(); await Promise.resolve()
    const queued = runtime.llamaCoachRuntime.load(artifact)
    await advance()
    expect(await first).toMatchObject({ kind: 'failure', message: expect.stringMatching(/Restart/) })
    expect(await queued).toMatchObject({ kind: 'failure' })
    cleanup.reject(new Error('late cleanup failure'))
    await Promise.resolve(); await Promise.resolve()
    expect(initLlama).toHaveBeenCalledTimes(1)
  })

  test.each(['getFormattedChat', 'tokenize', 'completion'])('stalled %s suppresses late output and prevents a new context', async stage => {
    const runtime = fresh()
    const stalled = deferred()
    const release = jest.fn().mockResolvedValue(undefined)
    const native = context({ completion: jest.fn().mockResolvedValue(result({ content: '{}' })), stopCompletion: jest.fn().mockResolvedValue(undefined), release, [stage]: jest.fn(() => stalled.promise) })
    const { initLlama } = require('llama.rn')
    initLlama.mockReset().mockResolvedValue(native)
    const loaded = await runtime.llamaCoachRuntime.load(artifact)
    const generation = loaded.session.generate(request())
    await Promise.resolve(); await Promise.resolve(); await Promise.resolve()
    const queued = runtime.llamaCoachRuntime.load(artifact)
    await advance()
    expect(await generation).toMatchObject({ kind: 'failure', message: expect.stringMatching(/Restart/) })
    expect(await queued).toMatchObject({ kind: 'failure' })
    const disposal = loaded.session.dispose()
    expect(loaded.session.dispose()).toBe(disposal)
    const rejection = expect(disposal).rejects.toThrow(/Restart/)
    await advance()
    await rejection
    expect(release).not.toHaveBeenCalled()
    stalled.resolve(stage === 'getFormattedChat' ? { type: 'jinja', prompt: 'p', has_media: false } : stage === 'tokenize' ? { tokens: [1], has_media: false } : result({ content: '{"stale":true}' }))
    await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); await Promise.resolve()
    expect(release).toHaveBeenCalledTimes(1)
    expect(initLlama).toHaveBeenCalledTimes(1)
  })

  test('explicit cancel times out while its native stop remains tracked', async () => {
    const runtime = fresh()
    const stop = deferred()
    const completion = deferred()
    const native = context({ completion: jest.fn(() => completion.promise), stopCompletion: jest.fn(() => stop.promise), release: jest.fn().mockResolvedValue(undefined) })
    const { initLlama } = require('llama.rn')
    initLlama.mockReset().mockResolvedValue(native)
    const loaded = await runtime.llamaCoachRuntime.load(artifact)
    const generation = loaded.session.generate(request())
    await Promise.resolve(); await Promise.resolve(); await Promise.resolve()
    const cancel = loaded.session.cancel()
    const rejection = expect(cancel).rejects.toThrow(/Restart/)
    await advance()
    await rejection
    expect(await generation).toMatchObject({ kind: 'failure' })
    const disposal = loaded.session.dispose()
    stop.resolve(); completion.resolve(result({ content: '{}' }))
    await disposal
    expect(native.release).toHaveBeenCalledTimes(1)
  })

  test.each(['stop', 'release'])('stalled %s bounds disposal without overlapping contexts', async stage => {
    const runtime = fresh()
    const stalled = deferred()
    const completion = deferred()
    const native = context({ completion: jest.fn(() => completion.promise), stopCompletion: jest.fn().mockImplementation(() => stage === 'stop' ? stalled.promise : Promise.resolve()), release: jest.fn().mockImplementation(() => stage === 'release' ? stalled.promise : Promise.resolve()) })
    const { initLlama } = require('llama.rn')
    initLlama.mockReset().mockResolvedValue(native)
    const loaded = await runtime.llamaCoachRuntime.load(artifact)
    let generation
    if (stage === 'stop') {
      generation = loaded.session.generate(request())
      await Promise.resolve(); await Promise.resolve(); await Promise.resolve()
    }
    const disposal = loaded.session.dispose()
    const rejection = expect(disposal).rejects.toThrow(/Restart/)
    const queued = runtime.llamaCoachRuntime.load(artifact)
    await advance()
    await rejection
    expect(await queued).toMatchObject({ kind: 'failure' })
    if (generation) expect(await generation).toMatchObject({ kind: 'failure' })
    if (stage === 'stop') { completion.resolve(result({ content: '{}' })); stalled.resolve() } else stalled.resolve()
    await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); await Promise.resolve()
    expect(initLlama).toHaveBeenCalledTimes(1)
  })
})

test('rapid conversation switches share one cache clear and disposal waits for native completion', async () => {
  let finish
  const clearCache = jest.fn(() => new Promise(resolve => { finish = resolve }))
  const release = jest.fn().mockResolvedValue(undefined)
  const session = createLlamaSession(context({ clearCache, release }))
  const first = session.reset()
  const second = session.reset()
  await expect(session.appendUserMessage('new conversation')).rejects.toThrow()
  expect((await session.generate(request())).kind).toBe('failure')
  const closing = session.dispose()
  await Promise.resolve()
  expect(clearCache).toHaveBeenCalledTimes(1)
  expect(release).not.toHaveBeenCalled()
  finish()
  await Promise.all([first, second, closing])
  expect(release).toHaveBeenCalledTimes(1)
})

test('a failed cache clear prevents reuse of the previous conversation', async () => {
  const session = createLlamaSession(context({
    clearCache: jest.fn().mockRejectedValue(new Error('clear failed')),
    release: jest.fn().mockResolvedValue(undefined),
  }))
  await expect(session.reset()).rejects.toThrow('clear failed')
  await expect(session.appendUserMessage('another conversation')).rejects.toThrow()
  await session.dispose()
})
