const React = require('react')
const renderer = require('react-test-renderer')

const mockInjectJavaScript = jest.fn()
let mockColors = { background: '#ffffff', foreground: '#111111' }
let mockReducedMotion = false

jest.mock('../../components/ui/useCadenceColors', () => ({
  useCadenceColors: () => mockColors,
}))

jest.mock('../../components/ui/Controls', () => {
  const mockReact = require('react')
  return {
    UiText: ({ children, ...props }) => mockReact.createElement('Text', props, children),
  }
})

jest.mock('../../assets/exercise-animations', () => ({
  exerciseDemoAsset: 42,
}))

jest.mock('react-native-reanimated', () => ({
  useReducedMotion: () => mockReducedMotion,
}))

jest.mock('react-native', () => ({
  Pressable: 'Pressable',
  AppState: { currentState: 'active', addEventListener: jest.fn(() => ({ remove: jest.fn() })) },
  Image: {
    resolveAssetSource: jest.fn(() => ({ uri: 'https://example.test/exercise-animations.html' })),
  },
}))

jest.mock('react-native/asset-registry', () => ({
  getAssetByID: jest.fn(() => ({ name: 'exercise-animations', hash: 'abc123' })),
}))

jest.mock('expo-asset', () => ({
  Asset: class MockAsset {
    async downloadAsync() {
      return { localUri: 'file:///app/exercise-animations.html' }
    }
  },
}))

jest.mock('react-native-webview', () => {
  const mockReact = require('react')
  return {
    WebView: mockReact.forwardRef((props, ref) => {
      mockReact.useImperativeHandle(ref, () => ({ injectJavaScript: mockInjectJavaScript }))
      return mockReact.createElement('WebView', props)
    }),
  }
})

const { ExerciseDemo } = require('../../features/exercises/components/ExerciseDemo.native')

describe('ExerciseDemo native WebView reuse', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockColors = { background: '#ffffff', foreground: '#111111' }
    mockReducedMotion = false
  })

  it('keeps source stable and updates theme in-place via hashchange without reload, including exercise and motion changes', async () => {
    let tree
    await renderer.act(async () => {
      tree = renderer.create(
        React.createElement(ExerciseDemo, {
          exerciseId: 'local:exercise:Bodyweight_Squat',
          exerciseName: 'Bodyweight Squat',
        })
      )
      await Promise.resolve()
      await Promise.resolve()
    })

    const webView = tree.root.findByType('WebView')
    const initialUri = webView.props.source.uri
    expect(initialUri).toBe(
      'file:///app/exercise-animations.html#mode=app&exercise=local%3Aexercise%3ABodyweight_Squat&surface=%23ffffff&ink=%23111111&still=0'
    )

    await renderer.act(async () => {
      webView.props.onLoadEnd()
    })
    expect(mockInjectJavaScript).not.toHaveBeenCalled()

    // Theme change updates hash in-place without reloading.
    mockColors = { background: '#101010', foreground: '#f0f0f0' }
    await renderer.act(async () => {
      tree.update(
        React.createElement(ExerciseDemo, {
          exerciseId: 'local:exercise:Bodyweight_Squat',
          exerciseName: 'Bodyweight Squat',
        })
      )
    })

    expect(tree.root.findByType('WebView').props.source.uri).toBe(initialUri)
    expect(mockInjectJavaScript).toHaveBeenCalledTimes(1)
    expect(mockInjectJavaScript.mock.calls[0][0]).toContain('window.location.hash =')
    expect(mockInjectJavaScript.mock.calls[0][0]).toContain('surface=%23101010')
    expect(mockInjectJavaScript.mock.calls[0][0]).not.toContain('reload()')

    // Exercise switch keeps the same WebView instance, updates hash, and selects the new clip.
    await renderer.act(async () => {
      tree.update(
        React.createElement(ExerciseDemo, {
          exerciseId: 'local:exercise:Pushups',
          exerciseName: 'Pushups',
        })
      )
    })

    expect(tree.root.findByType('WebView').props.source.uri).toBe(initialUri)
    expect(mockInjectJavaScript).toHaveBeenCalledTimes(2)
    expect(mockInjectJavaScript.mock.calls[1][0]).toContain('exercise=local%3Aexercise%3APushups')
    expect(mockInjectJavaScript.mock.calls[1][0]).not.toContain('reload()')

    mockReducedMotion = true
    await renderer.act(async () =>
      tree.update(
        React.createElement(ExerciseDemo, {
          exerciseId: 'squat',
          exerciseName: 'Squat',
        })
      )
    )
    expect(mockInjectJavaScript.mock.calls.at(-1)[0]).toContain('still=1')

    await renderer.act(async () => {
      tree.unmount()
    })
  })
})

it('pauses while hidden and retries the latest selection after a renderer failure', async () => {
  mockReducedMotion = false
  let tree
  const demo = (exerciseId, visible) =>
    React.createElement(ExerciseDemo, { exerciseId, exerciseName: exerciseId, visible })
  await renderer.act(async () => {
    tree = renderer.create(demo('a', true))
  })
  const view = tree.root.findByType('WebView')
  await renderer.act(async () => tree.update(demo('b', true)))
  await renderer.act(async () => tree.update(demo('c', false)))
  await renderer.act(async () => view.props.onLoadEnd())
  expect(mockInjectJavaScript.mock.calls.at(-1)[0]).toMatch(/exercise=c&.*still=1/)
  await renderer.act(async () => view.props.onRenderProcessGone())
  await renderer.act(async () =>
    tree.root.findByProps({ accessibilityRole: 'button' }).props.onPress()
  )
  expect(tree.root.findByType('WebView').props.source.uri).toContain('exercise=c&')
  await renderer.act(async () => tree.unmount())
})
