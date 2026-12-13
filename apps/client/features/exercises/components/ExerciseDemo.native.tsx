import { useCadenceColors } from '../../../components/ui/useCadenceColors'
import { Asset } from 'expo-asset'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AppState, Image, Pressable, type AssetRegistry } from 'react-native'
import { useReducedMotion } from 'react-native-reanimated'
import { WebView } from 'react-native-webview'
import { exerciseDemoAsset } from '../../../assets/exercise-animations'
import { UiText } from '../../../components/ui/Controls'
import type { ExerciseDemoProps } from './ExerciseDemo.types'

async function downloadDemoAsset() {
  // Use Metro's registry entry point because Expo's registry import fails in release builds.
  const registry: Pick<AssetRegistry, 'getAssetByID'> = require('react-native/asset-registry')
  const metadata = registry.getAssetByID(exerciseDemoAsset)
  const source = Image.resolveAssetSource(exerciseDemoAsset)
  if (!metadata || !source?.uri) return null

  const asset = new Asset({
    name: metadata.name,
    hash: metadata.hash,
    type: 'html',
    uri: source.uri,
  })
  return (await asset.downloadAsync()).localUri
}

let cachedDemoUri: string | undefined
let demoAssetPromise: Promise<string | null> | undefined

export function preloadExerciseDemo() {
  demoAssetPromise ??= downloadDemoAsset()
    .then((uri) => {
      if (uri) cachedDemoUri = uri
      else demoAssetPromise = undefined
      return uri
    })
    .catch(() => {
      demoAssetPromise = undefined
      return null
    })
  return demoAssetPromise
}

export function ExerciseDemo({
  exerciseId,
  exerciseName,
  height = 248,
  visible = true,
}: ExerciseDemoProps) {
  const { background, foreground } = useCadenceColors()
  const [localUri, setLocalUri] = useState<string | null | undefined>(cachedDemoUri)
  const [attempt, setAttempt] = useState(0)
  const [active, setActive] = useState(AppState.currentState === 'active')
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) =>
      setActive(state === 'active')
    )
    return () => subscription.remove()
  }, [])
  const reduceMotion = useReducedMotion() || !active || !visible
  const webViewRef = useRef<WebView<{}>>(null)
  const loadedRef = useRef(false)
  const appliedRef = useRef<string | null>(null)
  const demoHash = `mode=app&exercise=${encodeURIComponent(exerciseId)}&surface=${encodeURIComponent(background)}&ink=${encodeURIComponent(foreground)}&still=${Number(reduceMotion)}`
  const desiredRef = useRef(demoHash)
  desiredRef.current = demoHash

  useEffect(() => {
    if (cachedDemoUri) {
      setLocalUri(cachedDemoUri)
      return
    }

    let mounted = true

    void preloadExerciseDemo().then((uri) => {
      if (mounted) setLocalUri(uri)
    })
    return () => {
      mounted = false
    }
  }, [attempt])

  const initialSource = useMemo(() => {
    loadedRef.current = false
    if (!localUri) {
      appliedRef.current = null
      return null
    }
    const current = desiredRef.current
    appliedRef.current = current
    return { uri: `${localUri}#${current}` }
  }, [localUri])

  const syncDemo = useCallback(() => {
    if (!loadedRef.current || !appliedRef.current) return
    const next = desiredRef.current
    if (appliedRef.current === next) return
    appliedRef.current = next
    const hashLiteral = JSON.stringify(`#${next}`)
    webViewRef.current?.injectJavaScript(`window.location.hash = ${hashLiteral}; true;`)
  }, [])

  useEffect(() => {
    syncDemo()
  }, [demoHash, syncDemo])

  const handleLoadEnd = useCallback(() => {
    loadedRef.current = true
    syncDemo()
  }, [syncDemo])

  const handleFailure = useCallback(() => {
    loadedRef.current = false
    appliedRef.current = null
    setLocalUri(null)
  }, [])

  if (localUri === null)
    return (
      <Pressable
        accessibilityRole="button"
        onPress={() => {
          cachedDemoUri = undefined
          demoAssetPromise = undefined
          setLocalUri(undefined)
          setAttempt((value) => value + 1)
        }}
      >
        <UiText accessibilityRole="alert">The demo could not load. Retry</UiText>
      </Pressable>
    )
  if (!localUri || !initialSource)
    return <UiText accessibilityLiveRegion="polite">Loading demo…</UiText>

  return (
    <WebView
      ref={webViewRef}
      accessibilityLabel={`${exerciseName} movement demonstration`}
      source={initialSource}
      containerStyle={{ flex: 0, height }}
      style={{ backgroundColor: background }}
      allowFileAccess
      allowingReadAccessToURL={localUri}
      originWhitelist={['*']}
      onShouldStartLoadWithRequest={({ url }) => url.split('#')[0] === localUri}
      setSupportMultipleWindows={false}
      scrollEnabled={false}
      onLoadEnd={handleLoadEnd}
      onMessage={({ nativeEvent }) => {
        if (nativeEvent.data === 'demo-error') handleFailure()
      }}
      onError={handleFailure}
      onRenderProcessGone={handleFailure}
      onContentProcessDidTerminate={handleFailure}
    />
  )
}
