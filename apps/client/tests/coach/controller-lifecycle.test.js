const mockPrune = jest.fn(() => 0)
let mockDownloadFailure
let mockEvents = []
let mockOutputs = []
let mockDb

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
)
const mockAuthListeners = new Set()
const mockAuthState = { isProfileTransitioning: false, isDeviceDataErasing: false }
jest.mock('../../stores/authStore', () => {
  const useAuthStore = (selector) => selector(mockAuthState)
  useAuthStore.getState = () => mockAuthState
  useAuthStore.subscribe = (listener) => {
    mockAuthListeners.add(listener)
    return () => mockAuthListeners.delete(listener)
  }
  return { useAuthStore }
})
jest.mock('../../lib/db/ProfileSQLiteProvider', () => ({
  useProfileDatabase: () => mockDb,
  useProfileDatabaseCleanup: () => {},
}))
jest.mock('@tanstack/react-query', () => ({
  useQueryClient: () => ({ invalidateQueries: async () => {} }),
}))
jest.mock('../../features/coach/runtime/modelFiles', () => ({
  getVerifiedModel: async ({ sha256 }) => ({ kind: 'ready', artifact: { sha256, path: `file:///${sha256}.gguf`, byteSize: 1, verified: true } }),
  downloadCoachModel: async ({ sha256 }) => mockDownloadFailure ?? ({ kind: 'ready', artifact: { sha256, path: `file:///${sha256}.gguf`, byteSize: 1, verified: true } }),
  deleteCoachModel: () => {},
  pruneUnusedCoachModels: (...args) => mockPrune(...args),
}))
jest.mock('../../features/coach/runtime/llamaRuntime', () => ({
  llamaCoachRuntime: {
    load: async (artifact, options) => {
      mockEvents.push(['load', artifact.sha256, Boolean(options?.signal)])
      return {
        kind: 'ready',
        session: {
          appendSystemMessage: async () => {},
          appendUserMessage: async () => {},
          generate: async () => {
            mockEvents.push(['generate'])
            return { kind: 'final', content: mockOutputs.shift() }
          },
          reset: async () => {
            mockEvents.push(['reset'])
          },
          cancel: async () => {},
          dispose: async () => {
            mockEvents.push(['dispose'])
          },
        },
      }
    },
  },
}))

const React = require('react')
const { AppState, DeviceEventEmitter } = require('react-native')
const { act, create } = require('react-test-renderer')
const { useCoachController } = require('../../features/coach/hooks/useCoachController')
const { activeCoachModel } = require('../../features/coach/runtime/modelManifest')

AppState.addEventListener.mockImplementation((event, listener) =>
  DeviceEventEmitter.addListener(event, listener)
)

const flush = async () => {
  for (let i = 0; i < 15; i++) await new Promise((resolve) => setImmediate(resolve))
}

function Harness({ onController }) {
  onController(useCoachController())
  return null
}

beforeEach(() => {
  mockPrune.mockClear()
  mockEvents = []
  mockOutputs = []
  mockAuthState.isProfileTransitioning = false
  mockAuthState.isDeviceDataErasing = false
  mockAuthListeners.clear()
  mockDb = {
    getFirstAsync: async () => null,
    getAllAsync: async () => [],
    runAsync: async () => {},
  }
})

test('resets active session on newConversation without reloading, prunes stale files, and releases idle context in background', async () => {
  let controller
  let tree
  try {
    await act(async () => {
      tree = create(React.createElement(Harness, { onController: (c) => { controller = c } }))
      await flush()
    })

    expect(controller.status).toBe('ready')
    expect(mockPrune).toHaveBeenCalledTimes(1)
    expect(mockEvents).toEqual([['load', activeCoachModel.sha256, true]])

    await act(async () => {
      controller.newConversation()
      await flush()
    })
    expect(controller.status).toBe('ready')
    expect(mockEvents).toEqual([
      ['load', activeCoachModel.sha256, true],
      ['reset'],
    ])

    await act(async () => {
      DeviceEventEmitter.emit('change', 'background')
      await flush()
    })
    expect(controller.status).toBe('ready')
    expect(mockEvents).toEqual([
      ['load', activeCoachModel.sha256, true],
      ['reset'],
      ['dispose'],
    ])

    mockOutputs = [
      { action: 'reply', text: 'Keep rest periods consistent.' },
    ]
    await act(async () => {
      await controller.send('How long should I rest?')
      await flush()
    })
    expect(mockEvents).toEqual([
      ['load', activeCoachModel.sha256, true],
      ['reset'],
      ['dispose'],
      ['load', activeCoachModel.sha256, true],
      ['reset'],
      ['generate'],
    ])
  } finally {
    if (tree) await act(async () => tree.unmount())
  }
})

test('cancels pending draft and scroll timers on profile transition so old profile state never leaks', async () => {
  const writes = []
  mockDb = {
    getFirstAsync: async () => null,
    getAllAsync: async () => [],
    runAsync: async (_sql, id, _updatedAt, json) => {
      writes.push({ id, payload: JSON.parse(json) })
    },
  }
  let controller
  let tree
  try {
    await act(async () => {
      tree = create(React.createElement(Harness, { onController: (c) => { controller = c } }))
      await flush()
    })
    expect(controller.status).toBe('ready')

    await act(async () => {
      controller.setDraft('Profile A secret draft')
      controller.setScrollOffset(240)
    })

    // Profile switch starts before the 300ms debounce timer fires
    await act(async () => {
      mockAuthState.isProfileTransitioning = true
      for (const listener of mockAuthListeners) listener(mockAuthState)
      await new Promise((resolve) => setTimeout(resolve, 350))
      await flush()
    })

    expect(controller.draft).toBe('')
    expect(controller.items).toEqual([])
    expect(writes).toEqual([])
  } finally {
    if (tree) await act(async () => tree.unmount())
  }
})


test('failed replacement leaves the verified installation alone and offers the right recovery action', async () => {
  let controller
  let tree
  try {
    await act(async () => {
      tree = create(React.createElement(Harness, { onController: (c) => { controller = c } }))
      await flush()
    })
    expect(controller.status).toBe('ready')
    mockPrune.mockClear()
    for (const [code, message, instruction] of [
      ['insufficient_space', 'storage', 'Free up storage'],
      ['invalid_artifact', 'invalid', 'fresh copy'],
      ['io_error', 'offline', 'Check your connection'],
    ]) {
      mockDownloadFailure={kind:'failure',code,message}
      await act(async()=>{await controller.prepare(true);await flush()})
      expect(controller.status).toBe('error')
      expect(controller.notice).toContain(instruction)
      expect(controller.retryDownload).toBe(true)
      expect(mockPrune).not.toHaveBeenCalled()
    }
    mockDownloadFailure=undefined
    await act(async()=>{await controller.prepare(true);await flush()})
    expect(controller.status).toBe('ready')
    expect(controller.retryDownload).toBe(false)
    expect(mockPrune).toHaveBeenCalledTimes(1)
  } finally {
    mockDownloadFailure=undefined
    await act(async()=>tree?.unmount())
  }
})
