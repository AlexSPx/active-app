const mockRequestCameraPermission = jest.fn()
const mockTakePictureAsync = jest.fn()
const mockLaunchImageLibraryAsync = jest.fn()
const mockCaptureRef = jest.fn()
const mockShareIsAvailableAsync = jest.fn()
const mockShareAsync = jest.fn()
const mockMediaRequestPermissions = jest.fn()
const mockMediaAssetCreate = jest.fn()
let mockCameraGranted = false

jest.mock('react-native-reanimated', () => {
  const chain = () => {
    const builder = {
      duration: () => builder,
      delay: () => builder,
    }
    return builder
  }
  return {
    __esModule: true,
    default: { View: require('react-native').View },
    FadeInDown: chain(),
    useReducedMotion: jest.fn(() => false),
  }
})
jest.mock('../../utils/haptics', () => ({
  haptics: {
    success: jest.fn(),
    light: jest.fn(),
    selection: jest.fn(),
  },
}))
jest.mock('../../features/settings/stores/settingsStore', () => ({
  useSettingsStore: (selector) => selector({ bodyWeightUnit: 'kg' }),
}))
jest.mock('../../lib/hooks/useRepository', () => ({
  useExerciseRepository: jest.fn(),
  useWorkoutRepository: jest.fn(),
}))
jest.mock('../../lib/hooks/useProfileQueryKeys', () => ({
  useProfileQueryKeys: jest.fn(),
}))
jest.mock('../../components/feedback/FeedbackProvider', () => ({
  useOptionalFeedback: () => ({ show: jest.fn(), hide: jest.fn() }),
}))
jest.mock('../../components/ui/CadenceOverlay', () => ({
  CadenceOverlay: ({ children, ...props }) =>
    require('react').createElement('CadenceOverlay', props, props.open ? children : null),
}))
jest.mock('react-native', () => {
  const React = require('react')
  class MockAnimatedValue {
    constructor(v) {
      this._value = v
    }
    setValue(v) {
      this._value = v
    }
    stopAnimation() {}
  }
  return {
    Platform: { OS: 'android' },
    Animated: {
      Value: MockAnimatedValue,
      View: 'AnimatedView',
      timing: () => ({ start: (cb) => cb && cb({ finished: true }) }),
    },
    Image: 'Image',
    Pressable: 'Pressable',
    ScrollView: 'ScrollView',
    StyleSheet: {
      create: (s) => s,
      absoluteFill: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 },
      hairlineWidth: 1,
    },
    Text: 'Text',
    View: React.forwardRef((props, ref) => {
      if (ref && typeof ref === 'object') ref.current = { __mockView: true }
      return React.createElement('View', props, props.children)
    }),
  }
})
jest.mock('expo-camera', () => {
  const React = require('react')
  return {
    CameraView: React.forwardRef((props, ref) => {
      if (ref && typeof ref === 'object') {
        ref.current = { takePictureAsync: mockTakePictureAsync }
      }
      return React.createElement('CameraView', props, props.children)
    }),
    useCameraPermissions: () => [{ granted: mockCameraGranted }, mockRequestCameraPermission],
  }
})
jest.mock('expo-image-picker', () => ({
  launchImageLibraryAsync: (...args) => mockLaunchImageLibraryAsync(...args),
}))
jest.mock('expo-linear-gradient', () => ({
  LinearGradient: 'LinearGradient',
}))
jest.mock('expo-sharing', () => ({
  isAvailableAsync: (...args) => mockShareIsAvailableAsync(...args),
  shareAsync: (...args) => mockShareAsync(...args),
}))
jest.mock('expo-media-library', () => ({
  requestPermissionsAsync: (...args) => mockMediaRequestPermissions(...args),
  Asset: {
    create: (...args) => mockMediaAssetCreate(...args),
  },
}))
jest.mock('react-native-view-shot', () => ({
  captureRef: (...args) => mockCaptureRef(...args),
}))
jest.mock('react-native-svg', () => {
  const el = (name) => name
  return {
    __esModule: true,
    default: el('Svg'),
    Circle: el('Circle'),
    G: el('G'),
    Text: el('SvgText'),
    Defs: el('Defs'),
    Path: el('Path'),
    Pattern: el('Pattern'),
    RadialGradient: el('RadialGradient'),
    Rect: el('Rect'),
    Stop: el('Stop'),
  }
})
jest.mock('../../components/ui/icons', () => {
  const Icon = () => null
  return {
    ArrowLeft: Icon,
    Trophy: Icon,
    ChevronDown: Icon,
    ChevronUp: Icon,
    Camera: Icon,
    Download: Icon,
    ImageIcon: Icon,
    RefreshCw: Icon,
    Share: Icon,
    X: Icon,
  }
})
jest.mock('../../components/ui/Controls', () => ({
  Button: 'Button',
  IconButton: 'IconButton',
  UiText: 'Text',
}))
jest.mock('../../components/ui/useCadenceColors', () => ({
  useCadenceColors: () => ({
    background: '#faf7fc',
    foreground: '#2d2235',
    accent: '#624572',
    onAccent: '#ffffff',
    onSecondaryContainer: '#2d2235',
    muted: '#76627e',
    trend: '#17624b',
  }),
}))

const React = require('react')
const { act, create } = require('react-test-renderer')
const { haptics } = require('../../utils/haptics')
const { FinishedWorkoutCongrats } = require('../../components/FinishedWorkoutCongrats')

const upperPrHistory = [
  {
    id: 'prev_1',
    workoutId: 'w_upper',
    workoutTitle: 'Upper Body',
    createdAt: '2026-12-13T18:00:00.000Z',
    startTime: '2026-12-13T17:10:00.000Z',
    exerciseRecords: [
      { exerciseId: 'bench', exerciseName: 'Barbell Bench Press', reps: [5], weight: [85] },
    ],
  },
]

const upperPrRecord = {
  id: 'curr_1',
  workoutId: 'w_upper',
  workoutTitle: 'Upper Body',
  createdAt: '2026-12-20T18:54:00.000Z',
  startTime: '2026-12-20T18:00:00.000Z',
  exerciseRecords: [
    { exerciseId: 'bench', exerciseName: 'Barbell Bench Press', reps: [5], weight: [90] },
  ],
}

beforeEach(() => {
  jest.clearAllMocks()
  mockCameraGranted = false
  mockCaptureRef.mockResolvedValue('file:///tmp/workout-card.png')
  mockShareIsAvailableAsync.mockResolvedValue(true)
  mockShareAsync.mockResolvedValue()
  mockMediaRequestPermissions.mockResolvedValue({ granted: true })
  mockMediaAssetCreate.mockResolvedValue({ id: 'asset_1' })
})

it('shows the saved local duration, counts cardio intervals as sets, and triggers success haptics', () => {
  let renderer
  act(() => {
    renderer = create(
      React.createElement(FinishedWorkoutCongrats, {
        data: {
          id: 'local_record',
          workoutId: 'local_workout',
          workoutTitle: 'Cardio session',
          createdAt: '2026-10-15T10:01:30.000Z',
          startTime: '2026-10-15T10:00:00.000Z',
          exerciseRecords: [
            {
              exerciseName: 'Run',
              reps: [],
              weight: [],
              durationSeconds: [60, 30],
            },
          ],
        },
      })
    )
  })

  const text = renderer.root.findAllByType('Text').map((node) => node.children.join(''))
  expect(text).toContain('1:30')
  expect(text).toContain('2')
  expect(haptics.success).toHaveBeenCalledTimes(1)
  expect(text).not.toContain('Volume')
  act(() => renderer.root.findByType('Pressable').props.onPress())
  expect(renderer.root.findAllByType('Text').map((node) => node.children.join(''))).toEqual(
    expect.arrayContaining(['Interval 1', '1:00', 'Interval 2', '0:30'])
  )
  act(() => renderer.unmount())
})

it('switches between Photo, Transparent (alpha PNG), Plum, and Mint styles', () => {
  let renderer
  act(() => {
    renderer = create(
      React.createElement(FinishedWorkoutCongrats, {
        data: upperPrRecord,
        historyRecords: upperPrHistory,
      })
    )
  })

  expect(renderer.root.findAllByProps({ testID: 'session-share-card-capture' })).toHaveLength(0)
  const text = renderer.root.findAllByType('Text').map((node) => node.children.join(''))
  expect(text).toEqual(
    expect.arrayContaining([
      'Workout complete',
      'Personal record',
      'Barbell Bench Press · Est. 1RM',
      '+5.8 kg',
    ])
  )
  act(() => renderer.root.findByProps({ testID: 'finish-open-editor' }).props.onPress())
  const captureSurface = () =>
    renderer.root.find((node) => node.props.testID === 'session-share-card-capture')

  expect(captureSurface().props.style).toEqual(
    expect.arrayContaining([expect.objectContaining({ backgroundColor: '#32243f' })])
  )

  // Transparent mode keeps the captured view transparent so PNG export has real alpha
  act(() => {
    renderer.root.findByProps({ testID: 'share-style-transparent' }).props.onPress()
  })
  expect(captureSurface().props.style).toEqual(
    expect.arrayContaining([expect.objectContaining({ backgroundColor: 'transparent' })])
  )

  act(() => {
    renderer.root.findByProps({ testID: 'share-style-plum' }).props.onPress()
  })
  expect(captureSurface().props.style).toEqual(
    expect.arrayContaining([expect.objectContaining({ backgroundColor: '#32243f' })])
  )

  act(() => {
    renderer.root.findByProps({ testID: 'share-style-mint' }).props.onPress()
  })
  expect(captureSurface().props.style).toEqual(
    expect.arrayContaining([expect.objectContaining({ backgroundColor: '#ceefe1' })])
  )

  expect(haptics.selection).toHaveBeenCalledTimes(3)

  const poster = renderer.root.findAllByType('SvgText').map((node) => node.children.join(''))
  expect(poster).toEqual(
    expect.arrayContaining(['Upper Body', '450', 'kg', 'Total volume', '54 min'])
  )

  act(() => renderer.unmount())
})

it('opens live camera viewfinder, snaps a photo, and loads photos from library', async () => {
  mockCameraGranted = true
  mockTakePictureAsync.mockResolvedValue({ uri: 'file:///tmp/snapped.jpg' })
  mockLaunchImageLibraryAsync.mockResolvedValue({
    canceled: false,
    assets: [{ uri: 'file:///tmp/picked.jpg' }],
  })

  let renderer
  act(() => {
    renderer = create(
      React.createElement(FinishedWorkoutCongrats, {
        data: upperPrRecord,
        historyRecords: upperPrHistory,
      })
    )
  })

  act(() => renderer.root.findByProps({ testID: 'finish-open-editor' }).props.onPress())
  act(() => renderer.root.findByProps({ testID: 'share-style-photo' }).props.onPress())
  // Open camera viewfinder
  await act(async () => {
    await renderer.root.findByProps({ testID: 'share-card-snap-button' }).props.onPress()
  })
  expect(renderer.root.findAllByType('CameraView')).toHaveLength(1)

  // Snap photo from live camera
  await act(async () => {
    await renderer.root.findByProps({ testID: 'share-card-shutter' }).props.onPress()
  })
  expect(mockTakePictureAsync).toHaveBeenCalledWith({ quality: 0.92 })
  expect(haptics.light).toHaveBeenCalledTimes(1)
  expect(renderer.root.findAllByType('CameraView')).toHaveLength(0)
  expect(renderer.root.findByType('Image').props.source).toEqual({
    uri: 'file:///tmp/snapped.jpg',
  })

  // Pick photo from library
  await act(async () => {
    await renderer.root.findByProps({ testID: 'share-card-library-button' }).props.onPress()
  })
  expect(mockLaunchImageLibraryAsync).toHaveBeenCalledWith({
    mediaTypes: ['images'],
    quality: 0.92,
  })
  expect(renderer.root.findByType('Image').props.source).toEqual({
    uri: 'file:///tmp/picked.jpg',
  })

  act(() => renderer.unmount())
})

it('exports PNG via Share and Download PNG buttons and closes on Done', async () => {
  const onClose = jest.fn()
  let renderer
  act(() => {
    renderer = create(
      React.createElement(FinishedWorkoutCongrats, {
        data: upperPrRecord,
        historyRecords: upperPrHistory,
        onClose,
      })
    )
  })

  act(() => renderer.root.findByProps({ testID: 'finish-open-editor' }).props.onPress())
  // Switch to Transparent sticker mode and share
  act(() => {
    renderer.root.findByProps({ testID: 'share-style-transparent' }).props.onPress()
  })

  await act(async () => {
    await renderer.root.findByProps({ testID: 'finish-share-button' }).props.onPress()
  })
  expect(mockCaptureRef).toHaveBeenCalledTimes(1)
  expect(mockShareAsync).toHaveBeenCalledWith(
    'file:///tmp/workout-card.png',
    expect.objectContaining({ mimeType: 'image/png' })
  )

  // Save PNG to photo library
  await act(async () => {
    await renderer.root.findByProps({ testID: 'finish-save-png-button' }).props.onPress()
  })
  expect(mockMediaRequestPermissions).toHaveBeenCalledWith(true)
  expect(mockMediaAssetCreate).toHaveBeenCalledWith('file:///tmp/workout-card.png')

  act(() => renderer.root.findByProps({ accessibilityLabel: 'Back to recap' }).props.onPress())
  expect(onClose).not.toHaveBeenCalled()
  // Dismiss via Done
  act(() => {
    renderer.root.findByProps({ testID: 'finish-done-button' }).props.onPress()
  })
  expect(onClose).toHaveBeenCalledTimes(1)

  act(() => renderer.unmount())
})

it('expands recorded drop efforts under the parent set', () => {
  let renderer
  const data = {
    ...upperPrRecord,
    exerciseRecords: [
      {
        ...upperPrRecord.exerciseRecords[0],
        stagedSets: [{ setIndex: 0, technique: 'drop-set', efforts: [{ weight: 65, reps: 8 }] }],
      },
    ],
  }
  act(() => {
    renderer = create(React.createElement(FinishedWorkoutCongrats, { data, historyRecords: [] }))
  })
  const toggle = renderer.root.findByType('Pressable')
  act(() => toggle.props.onPress())
  const labels = () => renderer.root.findAllByType('Text').map((node) => node.children.join(''))
  expect(labels()).toEqual(expect.arrayContaining(['1 set', '90 kg × 5', '↳ Drop 1', '65 kg × 8']))
  act(() => toggle.props.onPress())
  expect(labels()).not.toContain('↳ Drop 1')
  act(() => renderer.unmount())
})

it('keeps the Coach comparison in the private recap and out of the share card', () => {
  const local = (record) => ({
    ...record,
    exerciseRecords: record.exerciseRecords.map((exercise) => ({
      ...exercise,
      warmupSetIndices: [],
      occurrence: 0,
    })),
  })
  let renderer
  act(() => {
    renderer = create(
      React.createElement(FinishedWorkoutCongrats, {
        data: local(upperPrRecord),
        historyRecords: upperPrHistory.map(local),
      })
    )
  })
  const text = () =>
    renderer.root
      .findAllByType('Text')
      .map((node) => node.children.join(''))
      .join(' ')
  expect(text()).toContain('Coach · Session review')
  expect(text()).toContain('90 kg, compared with 85 kg')
  act(() => renderer.root.findByProps({ testID: 'finish-open-editor' }).props.onPress())
  expect(text()).not.toContain('Coach · Session review')
  expect(text()).not.toContain('compared with 85 kg')
  act(() => renderer.unmount())
})
