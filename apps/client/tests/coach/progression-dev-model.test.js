const baseUrl = 'http://192.168.0.15:8100/qwen2.5-0.5b-instruct-q4_k_m.gguf'
const adapterUrl = 'http://192.168.0.15:8100/qwen2.5-0.5b-progression-extraction-lora.gguf'
const flag = 'EXPO_PUBLIC_COACH_PROGRESSION_ONLY'
const originalDev = global.__DEV__
const originalFlag = process.env[flag]

afterEach(() => {
  global.__DEV__ = originalDev
  if (originalFlag === undefined) delete process.env[flag]
  else process.env[flag] = originalFlag
})

test.each([
  [true, '1', true],
  [true, '0', false],
  [false, '1', false],
])('local progression files in dev=%s with flag=%s', (dev, enabled, allowed) => {
  global.__DEV__ = dev
  process.env[flag] = enabled
  jest.isolateModules(() => {
    const {
      activeCoachModel,
      getProgressionModelFiles,
      isCoachArtifactUrlAllowed,
      progressionExtractionModel,
    } = require('../../features/coach/runtime/modelManifest')
    const files = getProgressionModelFiles(baseUrl, adapterUrl)
    expect(files).toEqual(allowed ? {
      base: { ...progressionExtractionModel.base, url: baseUrl },
      adapter: { ...progressionExtractionModel.adapter, url: adapterUrl },
    } : undefined)
    expect(getProgressionModelFiles(baseUrl.replace('192.168.0.15', 'example.com'), adapterUrl)).toBeUndefined()
    expect(isCoachArtifactUrlAllowed({ ...activeCoachModel, url: baseUrl })).toBe(false)
    expect(!!getProgressionModelFiles('https://example.com/base', 'https://example.com/adapter')).toBe(!allowed)
    expect(isCoachArtifactUrlAllowed(activeCoachModel)).toBe(true)
  })
})

test('progression-only turns direct other requests to progression review without opening a general session', async () => {
  const { runConstrainedCoachTurn } = require('../../features/coach/constrainedTurn')
  const session = jest.fn()
  const extract = jest.fn()
  const readHistory = jest.fn()
  const result = await runConstrainedCoachTurn({
    message: 'Build me a workout',
    progression: { only: true, extract },
    session,
    readHistory,
    signal: new AbortController().signal,
    isCurrentProfile: () => true,
    maxOutputTokens: 500,
  })
  expect(result).toMatchObject({
    kind: 'response',
    response: { kind: 'clarification', question: expect.stringContaining('Name the exercise to review') },
  })
  expect(session).not.toHaveBeenCalled()
  expect(extract).not.toHaveBeenCalled()
  expect(readHistory).not.toHaveBeenCalled()
})
