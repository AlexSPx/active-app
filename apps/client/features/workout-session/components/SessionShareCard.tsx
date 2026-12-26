import { useId, type RefObject } from 'react'
import { Animated, Image, Pressable, StyleSheet, Text, View, type ViewInstance } from 'react-native'
import { CameraView, type CameraType } from 'expo-camera'
import { LinearGradient } from 'expo-linear-gradient'
import Svg, {
  G,
  Text as SvgText,
  Circle,
  Defs,
  Path,
  Pattern,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg'
import { RefreshCw, X } from '../../../components/ui/icons'
import {
  CARD_PALETTES,
  CARD_SCENES,
  type CardScene,
  type SessionFinishCardModel,
  type ShareCardStyle,
} from '../sessionFinishCard'

import { discCenterY, rings, plates, brandPath, posterText } from '../shareCardLayout'

export interface SessionShareCardProps {
  width: number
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

export function SessionShareCard({
  width,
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

  return (
    <View
      testID="session-share-card-frame"
      style={[
        styles.frame,
        { width },
        styleMode === 'transparent' && styles.transparentFrameBorder,
      ]}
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
              colors={['rgba(10, 9, 14, 0.40)', 'rgba(10, 9, 14, 0.48)', 'rgba(10, 9, 14, 0.62)']}
              locations={[0, 0.45, 1]}
              style={StyleSheet.absoluteFill}
              pointerEvents="none"
            />
          </View>
        )}

        {!cameraOpen && (
          <Svg
            width="100%"
            height="100%"
            viewBox="0 0 320 400"
            pointerEvents="none"
            accessibilityLabel={`${model.workoutTitle}, ${model.duration}, ${model.totalSets} sets${model.volume ? ', ' + model.volume + ' ' + model.unit : ''}`}
          >
            {palette.disc && (
              <G transform={`translate(239 ${discCenterY}) rotate(-30)`}>
                <Circle r={114} fill={palette.disc} />
                {rings.map((r) => (
                  <Circle key={r} r={r} stroke={palette.accent} opacity={0.22} fill="none" />
                ))}
                {plates.map(([x, y, width, height, rx]) => (
                  <Rect
                    key={x}
                    x={x}
                    y={y}
                    width={width}
                    height={height}
                    rx={rx}
                    fill={palette.accent}
                  />
                ))}
              </G>
            )}
            {posterText(model, styleMode).map(({ text, x, y, fontSize, fill }) => (
              <SvgText
                key={x + '-' + y}
                x={x}
                y={y}
                fill={fill}
                fontSize={fontSize}
                fontFamily="DM Sans Semibold"
              >
                {text}
              </SvgText>
            ))}
            <Path d="M22 278H298" stroke={palette.ink} opacity={0.28} />
            <Path
              d={brandPath}
              stroke={palette.accent}
              strokeWidth={2.5}
              strokeLinecap="round"
              fill="none"
            />
          </Svg>
        )}
      </View>

      {/* Shutter flash animation (outside captureViewRef) */}
      <Animated.View
        pointerEvents="none"
        style={[styles.shutterFlash, { opacity: flashOpacity }]}
      />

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
    alignSelf: 'center',
    aspectRatio: 4 / 5,
    borderRadius: 18,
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
  shutterFlash: {
    ...StyleSheet.absoluteFill,
    backgroundColor: '#ffffff',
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
