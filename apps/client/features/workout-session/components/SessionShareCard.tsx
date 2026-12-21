import { useId, useMemo, type RefObject } from 'react'
import {
  Animated,
  Image,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type TextStyle,
  type ViewInstance,
} from 'react-native'
import { CameraView, type CameraType } from 'expo-camera'
import { LinearGradient } from 'expo-linear-gradient'
import Svg, { Circle, Defs, Path, Pattern, RadialGradient, Rect, Stop } from 'react-native-svg'
import { Camera, ImageIcon, RefreshCw, X } from '../../../components/ui/icons'
import {
  buildSmoothTraceGeometry,
  CARD_PALETTES,
  CARD_SCENES,
  type CardScene,
  type SessionFinishCardModel,
  type ShareCardStyle,
} from '../sessionFinishCard'

export interface SessionShareCardProps {
  model: SessionFinishCardModel
  styleMode: ShareCardStyle
  photoUri: string | null
  cameraOpen: boolean
  cameraGranted: boolean
  cameraFacing: CameraType
  sceneIndex: number
  captureViewRef: RefObject<ViewInstance | null>
  cameraRef: RefObject<CameraView | null>
  flashOpacity: Animated.Value
  onOpenCamera: () => void
  onCloseCamera: () => void
  onSnapPhoto: () => void
  onPickFromLibrary: () => void
  onToggleCameraFacing: () => void
  onCycleScene: () => void
}

function CheckerboardBackdrop({ id }: { id: string }) {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" accessible={false}>
      <Svg width="100%" height="100%" aria-hidden>
        <Defs>
          <Pattern id={`${id}-chk`} width="16" height="16" patternUnits="userSpaceOnUse">
            <Rect width="16" height="16" fill="#201c26" />
            <Rect x="0" y="0" width="8" height="8" fill="#2b2633" />
            <Rect x="8" y="8" width="8" height="8" fill="#2b2633" />
          </Pattern>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${id}-chk)`} />
      </Svg>
    </View>
  )
}

function AtmosphericSceneBackdrop({ id, scene }: { id: string; scene: CardScene }) {
  return (
    <Svg
      width="100%"
      height="100%"
      viewBox="0 0 360 450"
      preserveAspectRatio="xMidYMid slice"
      style={StyleSheet.absoluteFill}
      aria-hidden
    >
      <Defs>
        <RadialGradient id={`${id}-key`} cx={scene.cx} cy={scene.cy} r="70%">
          <Stop offset="0%" stopColor={scene.a} />
          <Stop offset="50%" stopColor={scene.b} />
          <Stop offset="100%" stopColor={scene.c} />
        </RadialGradient>
        <RadialGradient id={`${id}-rim`} cx="18%" cy="88%" r="58%">
          <Stop offset="0%" stopColor={scene.accent} stopOpacity={0.55} />
          <Stop offset="100%" stopColor={scene.c} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Rect width="360" height="450" fill={`url(#${id}-key)`} />
      <Rect width="360" height="450" fill={`url(#${id}-rim)`} />
      <Circle cx="290" cy="88" r="76" fill="#ffffff" opacity={0.07} />
      <Circle cx="72" cy="378" r="96" fill={scene.accent} opacity={0.18} />
      <Circle cx="285" cy="355" r="110" fill="#07060a" opacity={0.45} />
    </Svg>
  )
}

function BrandBarbell({ color }: { color: string }) {
  return (
    <Svg width={14} height={14} viewBox="0 0 32 32" fill="none" aria-hidden>
      <Path
        d="M4 12v8m5-13v18m14-18v18m5-13v8M9 16h14"
        stroke={color}
        strokeWidth={2.6}
        strokeLinecap="round"
        opacity={0.85}
      />
    </Svg>
  )
}

export function SessionShareCard({
  model,
  styleMode,
  photoUri,
  cameraOpen,
  cameraGranted,
  cameraFacing,
  sceneIndex,
  captureViewRef,
  cameraRef,
  flashOpacity,
  onOpenCamera,
  onCloseCamera,
  onSnapPhoto,
  onPickFromLibrary,
  onToggleCameraFacing,
  onCycleScene,
}: SessionShareCardProps) {
  const uid = 'sharecard' + useId().replace(/[^a-zA-Z0-9]/g, '')
  const palette = CARD_PALETTES[styleMode]
  const scene = CARD_SCENES[sceneIndex % CARD_SCENES.length]
  const liveCameraActive = styleMode === 'photo' && cameraOpen && cameraGranted

  const trace = useMemo(
    () => buildSmoothTraceGeometry(model.tracePoints, 260, 56, 6, 8),
    [model.tracePoints]
  )

  const shadowStyle: TextStyle | undefined = palette.shadow
    ? {
        textShadowColor: 'rgba(0, 0, 0, 0.52)',
        textShadowOffset: { width: 0, height: 2 },
        textShadowRadius: 10,
      }
    : undefined

  return (
    <View
      testID="session-share-card-frame"
      style={[styles.frame, styleMode === 'transparent' && styles.transparentFrameBorder]}
    >
      {/* Checkerboard stays outside captureViewRef so transparent PNG export keeps true alpha */}
      {styleMode === 'transparent' && <CheckerboardBackdrop id={uid} />}

      {/* Captured view target for 1080x1350 PNG export */}
      <View
        ref={captureViewRef}
        collapsable={false}
        testID="session-share-card-capture"
        style={[styles.captureSurface, { backgroundColor: palette.background }]}
      >
        {styleMode === 'photo' && (
          <View style={StyleSheet.absoluteFill} pointerEvents="none">
            {liveCameraActive ? (
              <CameraView ref={cameraRef} facing={cameraFacing} style={StyleSheet.absoluteFill} />
            ) : !cameraOpen && photoUri ? (
              <Image
                source={{ uri: photoUri }}
                resizeMode="cover"
                style={StyleSheet.absoluteFill}
              />
            ) : (
              <AtmosphericSceneBackdrop id={uid} scene={scene} />
            )}
            <LinearGradient
              colors={['rgba(10, 9, 14, 0.40)', 'rgba(10, 9, 14, 0.16)', 'rgba(10, 9, 14, 0.62)']}
              locations={[0, 0.45, 1]}
              style={StyleSheet.absoluteFill}
              pointerEvents="none"
            />
          </View>
        )}

        <View
          pointerEvents="none"
          style={[
            styles.content,
            styleMode === 'photo' && cameraOpen && styles.contentWithViewfinder,
          ]}
        >
          {/* Top row: workout title + short date */}
          <View style={styles.topRow}>
            <Text
              numberOfLines={1}
              style={[styles.workoutTitle, { color: palette.ink }, shadowStyle]}
            >
              {model.workoutTitle}
            </Text>
            {!!model.dateLabel && (
              <Text style={[styles.dateLabel, { color: palette.sub }, shadowStyle]}>
                {model.dateLabel.toUpperCase()}
              </Text>
            )}
          </View>

          {/* Center: hero metric + single unboxed progression trace */}
          <View style={styles.center}>
            <View>
              <Text
                numberOfLines={1}
                style={[styles.heroLabel, { color: palette.sub }, shadowStyle]}
              >
                {model.heroLabel}
              </Text>
              <View style={styles.heroValueRow}>
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  style={[styles.heroValue, { color: palette.ink }, shadowStyle]}
                >
                  {model.heroValue}
                </Text>
                {!!model.heroUnit && (
                  <Text style={[styles.heroUnit, { color: palette.sub }, shadowStyle]}>
                    {model.heroUnit}
                  </Text>
                )}
              </View>
              {!!model.heroDelta && (
                <Text
                  numberOfLines={1}
                  style={[styles.heroDelta, { color: palette.accent }, shadowStyle]}
                >
                  {model.heroDelta}
                </Text>
              )}
            </View>

            {!!trace.path && (
              <View style={styles.traceWrap}>
                <Svg width="100%" height={52} viewBox="0 0 260 56" aria-hidden>
                  <Path
                    d={trace.path}
                    fill="none"
                    stroke={palette.trace}
                    strokeWidth={3}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  {trace.startPoint && (
                    <Circle
                      cx={trace.startPoint[0]}
                      cy={trace.startPoint[1]}
                      r={2.8}
                      fill={palette.trace}
                      opacity={0.48}
                    />
                  )}
                  {trace.endPoint && (
                    <Circle
                      cx={trace.endPoint[0]}
                      cy={trace.endPoint[1]}
                      r={5}
                      fill={palette.accent}
                    />
                  )}
                </Svg>
              </View>
            )}
          </View>

          {/* Bottom: 3 bare stats + brand wordmark */}
          <View style={styles.bottom}>
            <View style={styles.statsRow}>
              {model.stats.map((stat) => (
                <View key={stat.label} style={styles.statCol}>
                  <Text
                    numberOfLines={1}
                    style={[styles.statLabel, { color: palette.sub }, shadowStyle]}
                  >
                    {stat.label}
                  </Text>
                  <Text
                    numberOfLines={1}
                    style={[styles.statValue, { color: palette.ink }, shadowStyle]}
                  >
                    {stat.value}
                  </Text>
                </View>
              ))}
            </View>

            <View style={styles.brandRow}>
              <BrandBarbell color={palette.ink} />
              <Text style={[styles.brandText, { color: palette.sub }, shadowStyle]}>
                active next
              </Text>
            </View>
          </View>
        </View>
      </View>

      {/* Shutter flash animation (outside captureViewRef) */}
      <Animated.View
        pointerEvents="none"
        style={[styles.shutterFlash, { opacity: flashOpacity }]}
      />

      {/* Floating camera & library triggers on Photo mode when viewfinder is closed */}
      {styleMode === 'photo' && !cameraOpen && (
        <View style={styles.floatingControls}>
          <Pressable
            testID="share-card-library-button"
            accessibilityRole="button"
            accessibilityLabel="Choose photo from library"
            onPress={onPickFromLibrary}
            style={({ pressed }) => [styles.camPill, pressed && styles.pillPressed]}
          >
            <ImageIcon size={12} color="#ffffff" aria-hidden />
            <Text style={styles.camPillText}>Library</Text>
          </Pressable>
          <Pressable
            testID="share-card-snap-button"
            accessibilityRole="button"
            accessibilityLabel={photoUri ? 'Retake background photo' : 'Snap background photo'}
            onPress={onOpenCamera}
            style={({ pressed }) => [styles.camPill, pressed && styles.pillPressed]}
          >
            <Camera size={12} color="#ffffff" aria-hidden />
            <Text style={styles.camPillText}>{photoUri ? 'Retake' : 'Snap photo'}</Text>
          </Pressable>
        </View>
      )}

      {/* Live viewfinder reticles and shutter bar (outside captureViewRef) */}
      {styleMode === 'photo' && cameraOpen && (
        <View
          style={StyleSheet.absoluteFill}
          pointerEvents="box-none"
          testID="share-card-viewfinder"
        >
          <View pointerEvents="none" style={[styles.reticle, styles.reticleTl]} />
          <View pointerEvents="none" style={[styles.reticle, styles.reticleTr]} />
          <View pointerEvents="none" style={[styles.reticle, styles.reticleBl]} />
          <View pointerEvents="none" style={[styles.reticle, styles.reticleBr]} />

          <Pressable
            testID="share-card-close-camera"
            accessibilityRole="button"
            accessibilityLabel="Close camera viewfinder"
            onPress={onCloseCamera}
            style={({ pressed }) => [styles.closeCamBtn, pressed && styles.pillPressed]}
          >
            <X size={14} color="#ffffff" aria-hidden />
          </Pressable>

          <LinearGradient
            colors={['rgba(10, 9, 14, 0)', 'rgba(10, 9, 14, 0.84)']}
            style={styles.vfBar}
          >
            <Pressable
              testID="share-card-vf-library"
              accessibilityRole="button"
              accessibilityLabel="Choose photo from library"
              onPress={onPickFromLibrary}
              style={({ pressed }) => [styles.vfBtn, pressed && styles.pillPressed]}
            >
              <Text style={styles.vfBtnText}>Library</Text>
            </Pressable>

            <Pressable
              testID="share-card-shutter"
              accessibilityRole="button"
              accessibilityLabel="Take picture"
              onPress={onSnapPhoto}
              style={({ pressed }) => [styles.shutterOuter, pressed && styles.shutterPressed]}
            >
              <View style={styles.shutterInner} />
            </Pressable>

            {liveCameraActive ? (
              <Pressable
                testID="share-card-flip-camera"
                accessibilityRole="button"
                accessibilityLabel="Switch camera"
                onPress={onToggleCameraFacing}
                style={({ pressed }) => [styles.vfBtn, pressed && styles.pillPressed]}
              >
                <RefreshCw size={12} color="#ffffff" aria-hidden />
                <Text style={styles.vfBtnText}>Flip</Text>
              </Pressable>
            ) : (
              <Pressable
                testID="share-card-cycle-scene"
                accessibilityRole="button"
                accessibilityLabel="Switch backdrop scene"
                onPress={onCycleScene}
                style={({ pressed }) => [styles.vfBtn, pressed && styles.pillPressed]}
              >
                <Text style={styles.vfBtnText}>Scene</Text>
              </Pressable>
            )}
          </LinearGradient>
        </View>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  frame: {
    width: '100%',
    maxWidth: 344,
    alignSelf: 'center',
    aspectRatio: 4 / 5,
    borderRadius: 22,
    overflow: 'hidden',
    position: 'relative',
  },
  transparentFrameBorder: {
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: 'rgba(255, 255, 255, 0.25)',
  },
  captureSurface: {
    flex: 1,
    width: '100%',
    height: '100%',
  },
  content: {
    flex: 1,
    justifyContent: 'space-between',
    paddingHorizontal: 22,
    paddingTop: 22,
    paddingBottom: 20,
  },
  contentWithViewfinder: {
    paddingBottom: 68,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 10,
  },
  workoutTitle: {
    flexShrink: 1,
    fontSize: 15,
    lineHeight: 20,
    letterSpacing: -0.25,
    fontFamily: 'DM Sans Semibold',
  },
  dateLabel: {
    fontSize: 11,
    lineHeight: 15,
    letterSpacing: 0.6,
    fontFamily: 'DM Sans Medium',
    fontVariant: ['tabular-nums'],
  },
  center: {
    gap: 14,
    marginVertical: 'auto',
  },
  heroLabel: {
    fontSize: 12,
    lineHeight: 16,
    fontFamily: 'DM Sans Medium',
    marginBottom: 2,
  },
  heroValueRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
  },
  heroValue: {
    fontSize: 48,
    lineHeight: 50,
    letterSpacing: -2.2,
    fontFamily: 'DM Sans Semibold',
    fontWeight: Platform.OS === 'web' ? '700' : undefined,
    fontVariant: ['tabular-nums'],
  },
  heroUnit: {
    fontSize: 20,
    lineHeight: 24,
    letterSpacing: -0.4,
    fontFamily: 'DM Sans Medium',
  },
  heroDelta: {
    marginTop: 4,
    fontSize: 13,
    lineHeight: 18,
    letterSpacing: -0.15,
    fontFamily: 'DM Sans Semibold',
    fontVariant: ['tabular-nums'],
  },
  traceWrap: {
    width: '100%',
    height: 52,
  },
  bottom: {
    gap: 14,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 12,
  },
  statCol: {
    flex: 1,
    minWidth: 0,
  },
  statLabel: {
    fontSize: 10.5,
    lineHeight: 14,
    fontFamily: 'DM Sans Medium',
    marginBottom: 2,
  },
  statValue: {
    fontSize: 16,
    lineHeight: 19,
    letterSpacing: -0.4,
    fontFamily: 'DM Sans Semibold',
    fontVariant: ['tabular-nums'],
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  brandText: {
    fontSize: 11.5,
    lineHeight: 15,
    letterSpacing: -0.2,
    fontFamily: 'DM Sans Semibold',
  },
  shutterFlash: {
    ...StyleSheet.absoluteFill,
    backgroundColor: '#ffffff',
  },
  floatingControls: {
    position: 'absolute',
    right: 12,
    bottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  camPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.28)',
    backgroundColor: 'rgba(16, 14, 22, 0.62)',
  },
  camPillText: {
    color: '#ffffff',
    fontSize: 11,
    lineHeight: 14,
    fontFamily: 'DM Sans Semibold',
  },
  pillPressed: {
    opacity: 0.78,
  },
  reticle: {
    position: 'absolute',
    width: 16,
    height: 16,
    borderColor: 'rgba(255, 255, 255, 0.65)',
  },
  reticleTl: {
    top: 14,
    left: 14,
    borderTopWidth: 1.5,
    borderLeftWidth: 1.5,
    borderTopLeftRadius: 4,
  },
  reticleTr: {
    top: 14,
    right: 14,
    borderTopWidth: 1.5,
    borderRightWidth: 1.5,
    borderTopRightRadius: 4,
  },
  reticleBl: {
    bottom: 68,
    left: 14,
    borderBottomWidth: 1.5,
    borderLeftWidth: 1.5,
    borderBottomLeftRadius: 4,
  },
  reticleBr: {
    bottom: 68,
    right: 14,
    borderBottomWidth: 1.5,
    borderRightWidth: 1.5,
    borderBottomRightRadius: 4,
  },
  closeCamBtn: {
    position: 'absolute',
    top: 12,
    right: 12,
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.24)',
    backgroundColor: 'rgba(20, 18, 26, 0.64)',
  },
  vfBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  vfBtn: {
    height: 32,
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.24)',
    backgroundColor: 'rgba(20, 18, 26, 0.64)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  vfBtnText: {
    color: '#ffffff',
    fontSize: 11,
    lineHeight: 14,
    fontFamily: 'DM Sans Semibold',
  },
  shutterOuter: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 3,
    borderColor: '#ffffff',
    padding: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterInner: {
    width: '100%',
    height: '100%',
    borderRadius: 999,
    backgroundColor: '#ffffff',
  },
  shutterPressed: {
    transform: [{ scale: 0.92 }],
  },
})
