import {
  lazy,
  Suspense,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { Animated, Pressable, ScrollView, StyleSheet, View, type ViewInstance } from 'react-native'
import Reanimated, { FadeInDown, useReducedMotion } from 'react-native-reanimated'
import { QueryClientContext } from '@tanstack/react-query'
import { useCameraPermissions, type CameraType, type CameraView } from 'expo-camera'
import * as ImagePicker from 'expo-image-picker'
import Svg, { Rect } from 'react-native-svg'
import { useOptionalFeedback } from './feedback/FeedbackProvider'
import { CadenceOverlay } from './ui/CadenceOverlay'
import { Button, IconButton, UiText } from './ui/Controls'
import { ArrowLeft, Camera, Download, ImageIcon, Share } from './ui/icons'
import { useCadenceColors } from './ui/useCadenceColors'
import { postWorkoutAnalysis } from '../../../coach/src/postWorkoutAnalysis'
import { launchFacade } from '../features/launch/launchFacade'
import { useSettingsStore } from '../features/settings/stores/settingsStore'
import { useWorkoutRecords } from '../features/workouts/hooks/useWorkoutRecords'
import { WorkoutRecap } from '../features/workout-session/components/WorkoutRecap'
import { SessionShareCard } from '../features/workout-session/components/SessionShareCard'
import {
  buildSessionFinishCardModel,
  CARD_SCENES,
  CARD_PALETTES,
  type ShareCardStyle,
} from '../features/workout-session/sessionFinishCard'
import {
  captureShareCardPng,
  saveWorkoutCardImage,
  shareWorkoutCardImage,
} from '../features/workout-session/shareCardExport'
import { haptics } from '../utils/haptics'
import type { WorkoutRecord } from '../types/api'

const NextSessionReview = lazy(() => import('../features/coach/components/NextSessionReview'))

export type FinishedWorkoutCongratsProps = {
  data: WorkoutRecord
  visible?: boolean
  onClose?: () => void
  historyRecords?: WorkoutRecord[]
}

const STYLE_OPTIONS: readonly { value: ShareCardStyle; label: string }[] = [
  { value: 'plum', label: 'Plum' },
  { value: 'mint', label: 'Mint' },
  { value: 'photo', label: 'Photo' },
  { value: 'transparent', label: 'Transparent' },
]

function HistoryRecordsBridge({ onRecords }: { onRecords: (records: WorkoutRecord[]) => void }) {
  const { workoutRecords, loading, error } = useWorkoutRecords()
  useEffect(() => {
    if (!loading && !error) onRecords(workoutRecords)
  }, [workoutRecords, loading, error, onRecords])
  return null
}

function SwatchDot({
  value,
  selected,
  accentColor,
  surfaceColor,
}: {
  value: ShareCardStyle
  selected: boolean
  accentColor: string
  surfaceColor: string
}) {
  return (
    <View
      style={[
        styles.dotRing,
        selected && { borderColor: accentColor, backgroundColor: surfaceColor },
      ]}
    >
      {value === 'photo' && (
        <View style={[styles.dotFill, { backgroundColor: '#2c2836' }]}>
          <Camera size={13} color="#ffffff" aria-hidden />
        </View>
      )}
      {value === 'transparent' && (
        <View style={styles.dotFill}>
          <Svg width={22} height={22} viewBox="0 0 14 14" aria-hidden>
            <Rect width="14" height="14" fill="#ffffff" />
            <Rect x="0" y="0" width="7" height="7" fill="#b8b4be" />
            <Rect x="7" y="7" width="7" height="7" fill="#b8b4be" />
          </Svg>
        </View>
      )}
      {value === 'plum' && (
        <View style={[styles.dotFill, { backgroundColor: CARD_PALETTES.plum.background }]} />
      )}
      {value === 'mint' && (
        <View style={[styles.dotFill, { backgroundColor: CARD_PALETTES.mint.background }]} />
      )}
    </View>
  )
}

export function FinishedWorkoutCongrats({
  data,
  visible = true,
  onClose,
  historyRecords: historyRecordsProp,
}: FinishedWorkoutCongratsProps) {
  const unit = useSettingsStore((s) => s.bodyWeightUnit)
  const colors = useCadenceColors()
  const reducedMotion = useReducedMotion()
  const feedback = useOptionalFeedback()
  const queryClient = useContext(QueryClientContext)
  const [loadedHistory, setLoadedHistory] = useState<WorkoutRecord[]>([])

  const [editorSize, setEditorSize] = useState({ width: 320, height: 480 })
  const [editing, setEditing] = useState(false)
  const [position, setPosition] = useState<number | null>(null)
  const [styleMode, setStyleMode] = useState<ShareCardStyle>('plum')
  const [photoUri, setPhotoUri] = useState<string | null>(null)
  const [cameraOpen, setCameraOpen] = useState(false)
  const [cameraFacing, setCameraFacing] = useState<CameraType>('back')
  const [sceneIndex, setSceneIndex] = useState(0)
  const [busyAction, setBusyAction] = useState<'share' | 'save' | 'snap' | null>(null)

  const [cameraPermission, requestCameraPermission] = useCameraPermissions()
  const captureViewRef = useRef<ViewInstance | null>(null)
  const cameraRef = useRef<CameraView | null>(null)
  const flashOpacity = useRef(new Animated.Value(0)).current

  const historyRecords = historyRecordsProp ?? loadedHistory
  const shouldLoadHistory = !!queryClient && !historyRecordsProp && visible

  useEffect(() => {
    if (visible) {
      setEditing(false)
      setStyleMode('plum')
      setPhotoUri(null)
      setPosition(null)
      setCameraOpen(false)
      setBusyAction(null)
      haptics.success()
    } else {
      setCameraOpen(false)
      setBusyAction(null)
    }
  }, [visible, data.id])

  const serverAchievements = useMemo(
    () => launchFacade.training.getWorkoutAchievements(data),
    [data]
  )

  const model = useMemo(
    () =>
      buildSessionFinishCardModel({
        record: data,
        historyRecords,
        serverAchievements,
        unit,
      }),
    [data, historyRecords, serverAchievements, unit]
  )

  const analysis = useMemo(
    () => postWorkoutAnalysis(data, historyRecords, unit),
    [data, historyRecords, unit]
  )

  const triggerShutterFlash = useCallback(() => {
    flashOpacity.stopAnimation()
    flashOpacity.setValue(0.92)
    Animated.timing(flashOpacity, {
      toValue: 0,
      duration: 220,
      useNativeDriver: true,
    }).start()
    haptics.light()
  }, [flashOpacity])

  const handleSelectStyle = useCallback((next: ShareCardStyle) => {
    if (next !== 'photo') {
      setCameraOpen(false)
    }
    setStyleMode(next)
    haptics.selection()
  }, [])

  const handleOpenCamera = useCallback(async () => {
    setStyleMode('photo')
    let granted = !!cameraPermission?.granted
    if (!granted && requestCameraPermission) {
      try {
        const res = await requestCameraPermission()
        granted = !!res?.granted
      } catch {
        granted = false
      }
    }
    setCameraOpen(true)
    if (!granted) {
      feedback?.show('Camera preview unavailable', {
        message: 'Allow camera access to snap live, or pick a photo from Library.',
      })
    }
  }, [cameraPermission?.granted, requestCameraPermission, feedback])

  const handleSnapPhoto = useCallback(async () => {
    if (busyAction === 'snap') return
    setBusyAction('snap')
    try {
      if (cameraPermission?.granted && cameraRef.current?.takePictureAsync) {
        const shot = await cameraRef.current.takePictureAsync({ quality: 0.92 })
        if (shot?.uri) {
          setPhotoUri(shot.uri)
        }
      } else {
        setPhotoUri(null)
      }
      setCameraOpen(false)
      triggerShutterFlash()
    } catch {
      feedback?.show('Could not take photo', {
        message: 'Try again or choose a photo from Library.',
      })
    } finally {
      setBusyAction(null)
    }
  }, [busyAction, cameraPermission?.granted, feedback, triggerShutterFlash])

  const handlePickFromLibrary = useCallback(async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.92,
      })
      if (!result.canceled && result.assets?.[0]?.uri) {
        setPhotoUri(result.assets[0].uri)
        setStyleMode('photo')
        setCameraOpen(false)
      }
    } catch {
      feedback?.show('Could not open library', {
        message: 'Check photo library permissions and try again.',
      })
    }
  }, [feedback])

  const handleToggleCameraFacing = useCallback(() => {
    setCameraFacing((current) => (current === 'back' ? 'front' : 'back'))
  }, [])

  const handleCycleScene = useCallback(() => {
    setSceneIndex((current) => (current + 1) % CARD_SCENES.length)
  }, [])

  const handleExport = useCallback(
    async (action: 'share' | 'save') => {
      if (busyAction) return
      setBusyAction(action)
      if (cameraOpen) setCameraOpen(false)
      try {
        const uri = await captureShareCardPng({
          viewRef: captureViewRef,
          model,
          style: styleMode,
          photoUri,
          sceneIndex,
        })
        const result =
          action === 'share'
            ? await shareWorkoutCardImage({
                uri,
                workoutTitle: model.workoutTitle,
                style: styleMode,
              })
            : await saveWorkoutCardImage({
                uri,
                workoutTitle: model.workoutTitle,
                style: styleMode,
              })
        if (result.message) {
          feedback?.show(action === 'share' ? 'Share card' : 'Workout card', {
            message: result.message,
          })
        }
      } catch {
        feedback?.show(action === 'share' ? 'Could not share image' : 'Could not save PNG', {
          message: 'Please try again.',
        })
      } finally {
        setBusyAction(null)
      }
    },
    [busyAction, cameraOpen, feedback, model, photoUri, sceneIndex, styleMode]
  )

  if (!visible) return null

  const snapPoints = [92, 68]
  // Reserve room for the swatches and photo actions before fitting the 4:5 preview.
  const toolsHeight = cameraOpen ? 0 : styleMode === 'photo' ? 140 : 84
  const previewWidth = Math.min(
    344,
    editorSize.width,
    Math.max(180, ((editorSize.height - toolsHeight) * 4) / 5)
  )

  return (
    <CadenceOverlay
      open={visible}
      onOpenChange={(open) => {
        if (!open) onClose?.()
      }}
      snapPoints={snapPoints}
      position={position ?? (editing || model.exerciseCount + model.records.length > 3 ? 0 : 1)}
      onPositionChange={setPosition}
    >
      {shouldLoadHistory && <HistoryRecordsBridge onRecords={setLoadedHistory} />}
      <View className="flex-1 gap-field">
        {editing && (
          <View className="flex-row items-center gap-1">
            <IconButton
              variant="ghost"
              accessibilityLabel="Back to recap"
              disabled={busyAction !== null}
              onPress={() => {
                setEditing(false)
                setCameraOpen(false)
                setPosition(null)
              }}
            >
              <ArrowLeft size={21} color={colors.foreground} aria-hidden />
            </IconButton>
            <UiText textRole="sectionHeading" accessibilityRole="header">
              Share card
            </UiText>
          </View>
        )}
        <ScrollView
          key={editing ? 'editor' : 'recap'}
          onLayout={
            editing
              ? (event) => {
                  const { width, height } = event.nativeEvent.layout
                  setEditorSize({ width, height })
                }
              : undefined
          }
          className="flex-1"
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <Reanimated.View
            className="gap-field"
            entering={reducedMotion ? undefined : FadeInDown.duration(180)}
          >
            {!editing ? (
              <>
                <WorkoutRecap model={model} exercises={data.exerciseRecords} analysis={analysis} />
                {queryClient && visible && data.id && data.workoutId && (
                  <Suspense fallback={null}>
                    <NextSessionReview
                      key={data.id}
                      recordId={data.id}
                      workoutId={data.workoutId}
                      unit={unit}
                    />
                  </Suspense>
                )}
              </>
            ) : (
              <>
                <SessionShareCard
                  width={previewWidth}
                  model={model}
                  styleMode={styleMode}
                  photoUri={photoUri}
                  cameraOpen={cameraOpen}
                  cameraGranted={!!cameraPermission?.granted}
                  cameraFacing={cameraFacing}
                  sceneIndex={sceneIndex}
                  captureViewRef={captureViewRef}
                  cameraRef={cameraRef}
                  flashOpacity={flashOpacity}
                  onCloseCamera={() => setCameraOpen(false)}
                  onSnapPhoto={() => void handleSnapPhoto()}
                  onPickFromLibrary={() => void handlePickFromLibrary()}
                  onToggleCameraFacing={handleToggleCameraFacing}
                  onCycleScene={handleCycleScene}
                />
                {!cameraOpen && (
                  <>
                    <View
                      className="flex-row flex-wrap items-center justify-between gap-1"
                      accessibilityRole="radiogroup"
                      accessibilityLabel="Share card background style"
                    >
                      {STYLE_OPTIONS.map((option) => {
                        const selected = styleMode === option.value
                        return (
                          <Pressable
                            key={option.value}
                            testID={`share-style-${option.value}`}
                            accessibilityRole="radio"
                            accessibilityLabel={option.label}
                            accessibilityState={{ checked: selected }}
                            onPress={() => handleSelectStyle(option.value)}
                            disabled={busyAction !== null}
                            className={`min-h-touch grow items-center justify-center gap-1 rounded-control px-1 py-2 ${selected ? 'bg-raised' : ''}`}
                          >
                            <SwatchDot
                              value={option.value}
                              selected={selected}
                              accentColor={colors.accent}
                              surfaceColor={colors.background}
                            />
                            <UiText textRole={selected ? 'captionEmphasis' : 'caption'}>
                              {option.label}
                            </UiText>
                          </Pressable>
                        )
                      })}
                    </View>

                    {styleMode === 'photo' && (
                      <View className="flex-row gap-2">
                        <Button
                          testID="share-card-library-button"
                          variant="secondary"
                          disabled={busyAction !== null}
                          className="flex-1 flex-row gap-2"
                          onPress={() => void handlePickFromLibrary()}
                        >
                          <ImageIcon size={16} color={colors.onSecondaryContainer} aria-hidden />
                          <UiText textRole="captionOnSecondary">Library</UiText>
                        </Button>
                        <Button
                          testID="share-card-snap-button"
                          variant="secondary"
                          disabled={busyAction !== null}
                          className="flex-1 flex-row gap-2"
                          onPress={() => void handleOpenCamera()}
                        >
                          <Camera size={16} color={colors.onSecondaryContainer} aria-hidden />
                          <UiText textRole="captionOnSecondary">
                            {photoUri ? 'Retake' : 'Take photo'}
                          </UiText>
                        </Button>
                      </View>
                    )}
                  </>
                )}
              </>
            )}
          </Reanimated.View>
        </ScrollView>

        {!cameraOpen && (
          <View className="shrink-0 flex-row gap-2">
            {!editing ? (
              <>
                <Button
                  testID="finish-open-editor"
                  variant="secondary"
                  className="flex-1 flex-row gap-2"
                  onPress={() => {
                    setEditing(true)
                    setPosition(0)
                  }}
                >
                  <Share size={16} color={colors.onSecondaryContainer} aria-hidden />
                  <UiText textRole="captionOnSecondary">Share card</UiText>
                </Button>
                <Button testID="finish-done-button" className="flex-1" onPress={onClose}>
                  Done
                </Button>
              </>
            ) : (
              <>
                <Button
                  testID="finish-share-button"
                  variant="primary"
                  className="flex-1"
                  loading={busyAction === 'share'}
                  disabled={busyAction !== null || cameraOpen}
                  onPress={() => void handleExport('share')}
                >
                  <View className="flex-row items-center gap-2">
                    <Share size={15} color={colors.onAccent} aria-hidden />
                    <UiText textRole="bodyOnAccent">Share</UiText>
                  </View>
                </Button>
                <IconButton
                  testID="finish-save-png-button"
                  variant="secondary"
                  accessibilityLabel="Download PNG"
                  loading={busyAction === 'save'}
                  disabled={busyAction !== null || cameraOpen}
                  onPress={() => void handleExport('save')}
                >
                  <Download size={16} color={colors.onSecondaryContainer} aria-hidden />
                </IconButton>
              </>
            )}
          </View>
        )}
      </View>
    </CadenceOverlay>
  )
}

export default FinishedWorkoutCongrats

const styles = StyleSheet.create({
  dotRing: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  dotFill: {
    width: 22,
    height: 22,
    borderRadius: 11,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(0, 0, 0, 0.18)',
  },
})
