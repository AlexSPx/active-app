import { useCadenceColors } from '../../../components/ui/useCadenceColors'
import { Asset } from 'expo-asset'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Image, type AssetRegistry } from 'react-native'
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

type DemoState = {
  exerciseId: string
  reduceMotion: boolean
  hash: string
}

export function ExerciseDemo({ exerciseId, exerciseName, height = 248 }: ExerciseDemoProps) {
  const { background, foreground } = useCadenceColors()
  const [localUri, setLocalUri] = useState<string | null | undefined>(cachedDemoUri)
  const reduceMotion = useReducedMotion()
  const webViewRef = useRef<WebView<{}>>(null)
  const loadedRef = useRef(false)
  const appliedRef = useRef<DemoState | null>(null)
  const demoHash = `mode=app&exercise=${encodeURIComponent(exerciseId)}&surface=${encodeURIComponent(background)}&ink=${encodeURIComponent(foreground)}&still=${Number(reduceMotion)}`
  const desiredRef = useRef<DemoState>({ exerciseId, reduceMotion, hash: demoHash })
  desiredRef.current = { exerciseId, reduceMotion, hash: demoHash }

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
  }, [])

  const initialSource = useMemo(() => {
    loadedRef.current = false
    if (!localUri) {
      appliedRef.current = null
      return null
    }
    const current = desiredRef.current
    appliedRef.current = { ...current }
    return { uri: `${localUri}#${current.hash}` }
  }, [localUri])

  const syncDemo = useCallback(() => {
    if (!loadedRef.current || !appliedRef.current) return
    const next = desiredRef.current
    const prev = appliedRef.current
    if (prev.hash === next.hash) return

    const needsReload =
      prev.exerciseId !== next.exerciseId || prev.reduceMotion !== next.reduceMotion
    appliedRef.current = { ...next }
    const hashLiteral = JSON.stringify(`#${next.hash}`)
    if (needsReload) {
      // ponytail: exercise-animations.html only listens to hashchange for surface/ink colors and
      // parses exercise/still once at module init; drop reload() if viewer.mjs adds hashchange support.
      loadedRef.current = false
      webViewRef.current?.injectJavaScript(
        `window.location.hash = ${hashLiteral}; window.location.reload(); true;`
      )
      return
    }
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

  if (localUri === null) return <UiText accessibilityRole="alert">The demo could not load.</UiText>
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
      onError={handleFailure}
      onRenderProcessGone={handleFailure}
      onContentProcessDidTerminate={handleFailure}
    />
  )
}
