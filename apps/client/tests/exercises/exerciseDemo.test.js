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

  it('keeps source stable and updates theme in-place via hashchange without reload, reloading only when exercise or motion changes', async () => {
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

    // Exercise switch keeps the same WebView instance, updates hash, and triggers reload for the new clip.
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
    expect(mockInjectJavaScript.mock.calls[1][0]).toContain('window.location.reload()')

    await renderer.act(async () => {
      tree.unmount()
    })
  })
})
