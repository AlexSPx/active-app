jest.mock('react-native', () => ({
  Platform: { OS: 'ios' },
}))
jest.mock('../../lib/hooks/useRepository', () => ({
  useExerciseRepository: jest.fn(),
  useWorkoutRepository: jest.fn(),
}))
jest.mock('../../lib/hooks/useProfileQueryKeys', () => ({
  useProfileQueryKeys: jest.fn(),
}))

jest.mock('expo-sharing', () => ({
  isAvailableAsync: jest.fn(),
  shareAsync: jest.fn(),
}))

jest.mock('expo-media-library', () => ({
  requestPermissionsAsync: jest.fn(),
  Asset: {
    create: jest.fn(),
  },
}))

jest.mock('react-native-view-shot', () => ({
  captureRef: jest.fn(),
}))

const { Platform } = require('react-native')
const Sharing = require('expo-sharing')
const MediaLibrary = require('expo-media-library')
const { captureRef } = require('react-native-view-shot')
const {
  buildSessionFinishCardModel,
  formatDurationStat,
  formatDurationSummary,
} = require('../../features/workout-session/sessionFinishCard')
const {
  captureShareCardPng,
  saveWorkoutCardImage,
  shareCardFilename,
  shareWorkoutCardImage,
} = require('../../features/workout-session/shareCardExport')

beforeEach(() => {
  jest.clearAllMocks()
  Platform.OS = 'ios'
})

describe('buildSessionFinishCardModel', () => {
  it('detects local 1RM and volume PRs from history without double-counting the current record', () => {
    const prior1 = {
      id: 'rec_1',
      workoutId: 'w_upper',
      workoutTitle: 'Upper Body',
      createdAt: '2026-12-06T18:00:00.000Z',
      startTime: '2026-12-06T17:10:00.000Z',
      exerciseRecords: [
        {
          exerciseId: 'bench',
          exerciseName: 'Barbell Bench Press',
          reps: [5, 5],
          weight: [80, 80],
        },
        {
          exerciseId: 'incline',
          exerciseName: 'Incline Dumbbell Press',
          reps: [10, 10],
          weight: [24, 24],
        },
      ],
    }

    const prior2 = {
      id: 'rec_2',
      workoutId: 'w_upper',
      workoutTitle: 'Upper Body',
      createdAt: '2026-12-13T18:00:00.000Z',
      startTime: '2026-12-13T17:10:00.000Z',
      exerciseRecords: [
        {
          exerciseId: 'bench',
          exerciseName: 'Barbell Bench Press',
          reps: [5, 5],
          weight: [85, 85],
        },
        {
          exerciseId: 'incline',
          exerciseName: 'Incline Dumbbell Press',
          reps: [10, 10],
          weight: [26, 26],
        },
      ],
    }

    const current = {
      id: 'rec_3',
      workoutId: 'w_upper',
      workoutTitle: 'Upper Body',
      createdAt: '2026-12-20T18:54:00.000Z',
      startTime: '2026-12-20T18:00:00.000Z',
      exerciseRecords: [
        {
          exerciseId: 'bench',
          exerciseName: 'Barbell Bench Press',
          reps: [5, 5],
          weight: [90, 90],
        },
        {
          exerciseId: 'incline',
          exerciseName: 'Incline Dumbbell Press',
          reps: [10, 10],
          weight: [30, 30],
        },
      ],
    }

    // Pass current inside historyRecords as SQLite getAllRecords() does right after save.
    const model = buildSessionFinishCardModel({
      record: current,
      historyRecords: [current, prior2, prior1],
      unit: 'kg',
    })

    expect(model).toMatchObject({
      workoutTitle: 'Upper Body',
      duration: '54 min',
      totalSets: 4,
      exerciseCount: 2,
      volume: '1,500',
      unit: 'kg',
    })
    expect(model.records[0]).toMatchObject({
      name: 'Barbell Bench Press',
      kind: 'Est. 1RM',
      value: '105 kg',
      delta: '+5.8 kg',
    })
  })

  it('shows volume without a record banner when no PR is hit', () => {
    const history = [
      {
        id: 'r1',
        workoutId: 'w_lower',
        workoutTitle: 'Lower Body',
        createdAt: '2026-12-08T18:00:00.000Z',
        startTime: '2026-12-08T17:15:00.000Z',
        exerciseRecords: [
          { exerciseId: 'squat', exerciseName: 'Squat', reps: [5, 5], weight: [120, 120] },
        ],
      },
      {
        id: 'r2',
        workoutId: 'w_lower',
        workoutTitle: 'Lower Body',
        createdAt: '2026-12-15T18:00:00.000Z',
        startTime: '2026-12-15T17:15:00.000Z',
        exerciseRecords: [
          { exerciseId: 'squat', exerciseName: 'Squat', reps: [5, 5], weight: [100, 100] },
        ],
      },
      {
        id: 'r3',
        workoutId: 'w_lower',
        workoutTitle: 'Lower Body',
        createdAt: '2026-12-18T18:00:00.000Z',
        startTime: '2026-12-18T17:15:00.000Z',
        exerciseRecords: [
          { exerciseId: 'squat', exerciseName: 'Squat', reps: [5, 5], weight: [105, 105] },
        ],
      },
    ]

    const current = {
      id: 'r4',
      workoutId: 'w_lower',
      workoutTitle: 'Lower Body',
      createdAt: '2026-12-20T18:48:00.000Z',
      startTime: '2026-12-20T18:00:00.000Z',
      exerciseRecords: [
        { exerciseId: 'squat', exerciseName: 'Squat', reps: [5, 5], weight: [110, 110] },
      ],
    }

    const model = buildSessionFinishCardModel({
      record: current,
      historyRecords: history,
      unit: 'kg',
    })

    expect(model).toMatchObject({ volume: '1,100', duration: '48 min', totalSets: 2, records: [] })
  })

  it('handles first-time cardio sessions cleanly without fake PR deltas', () => {
    const current = {
      id: 'cardio_1',
      workoutId: 'w_run',
      workoutTitle: 'Cardio session',
      createdAt: '2026-10-15T10:01:30.000Z',
      startTime: '2026-10-15T10:00:00.000Z',
      exerciseRecords: [{ exerciseName: 'Run', reps: [], weight: [], durationSeconds: [60, 30] }],
    }

    const model = buildSessionFinishCardModel({
      record: current,
      historyRecords: [],
      unit: 'lb',
    })

    expect(model).toMatchObject({ volume: null, duration: '1:30', totalSets: 2, records: [] })
  })

  it('merges server achievements when local history is empty', () => {
    const current = {
      id: 'srv_1',
      workoutId: 'w_push',
      workoutTitle: 'Push Day',
      createdAt: '2026-12-20T18:00:00.000Z',
      startTime: '2026-12-20T17:15:00.000Z',
      exerciseRecords: [
        { exerciseId: 'ohp', exerciseName: 'Overhead Press', reps: [5], weight: [60] },
      ],
    }

    const model = buildSessionFinishCardModel({
      record: current,
      historyRecords: [],
      serverAchievements: [{ type: '1RM', value: 70, exercise: 'Overhead Press', setIndex: 0 }],
      unit: 'kg',
    })

    expect(model.records[0]).toMatchObject({
      name: 'Overhead Press',
      kind: 'Est. 1RM',
      value: '70 kg',
      delta: undefined,
    })
  })
})

describe('duration formatting', () => {
  it('formats short and long durations', () => {
    expect(formatDurationStat(90)).toBe('1:30')
    expect(formatDurationStat(3240)).toBe('54m')
    expect(formatDurationStat(4320)).toBe('1h 12m')
    expect(formatDurationSummary(3240)).toBe('54 min')
  })
})

describe('shareCardExport', () => {
  it('slugifies workout filenames cleanly', () => {
    expect(shareCardFilename('Upper Body #1!', 'transparent')).toBe(
      'active-next-upper-body-1-transparent.png'
    )
    expect(shareCardFilename('   ', 'plum')).toBe('active-next-workout-plum.png')
  })

  it('captures 1080x1350 PNG tmpfile on native and shares via expo-sharing', async () => {
    captureRef.mockResolvedValue('file:///tmp/card.png')
    Sharing.isAvailableAsync.mockResolvedValue(true)
    Sharing.shareAsync.mockResolvedValue()

    const uri = await captureShareCardPng({
      viewRef: { current: { mockNode: true } },
      model: { workoutTitle: 'Upper Body' },
      style: 'transparent',
      photoUri: null,
      sceneIndex: 0,
    })

    expect(uri).toBe('file:///tmp/card.png')
    expect(captureRef).toHaveBeenCalledWith(
      { mockNode: true },
      { format: 'png', result: 'tmpfile', width: 1080, height: 1350 }
    )

    const result = await shareWorkoutCardImage({
      uri,
      workoutTitle: 'Upper Body',
      style: 'transparent',
    })
    expect(result.shared).toBe(true)
    expect(Sharing.shareAsync).toHaveBeenCalledWith('file:///tmp/card.png', {
      mimeType: 'image/png',
      UTI: 'public.png',
      dialogTitle: 'Share Upper Body',
    })
  })

  it('requests write-only photo permission and saves PNG via expo-media-library Asset.create', async () => {
    MediaLibrary.requestPermissionsAsync.mockResolvedValue({ granted: true })
    MediaLibrary.Asset.create.mockResolvedValue({ id: 'asset_1' })

    const ok = await saveWorkoutCardImage({
      uri: 'file:///tmp/sticker.png',
      workoutTitle: 'Upper Body',
      style: 'transparent',
    })
    expect(MediaLibrary.requestPermissionsAsync).toHaveBeenCalledWith(true, ['photo'])
    expect(MediaLibrary.Asset.create).toHaveBeenCalledWith('file:///tmp/sticker.png')
    expect(ok).toEqual({
      saved: true,
      message: 'Saved transparent PNG sticker to Photos.',
    })

    MediaLibrary.requestPermissionsAsync.mockResolvedValue({ granted: false })
    const denied = await saveWorkoutCardImage({
      uri: 'file:///tmp/sticker.png',
      workoutTitle: 'Upper Body',
      style: 'photo',
    })
    expect(denied.saved).toBe(false)
    expect(MediaLibrary.Asset.create).toHaveBeenCalledTimes(1)
  })
})
