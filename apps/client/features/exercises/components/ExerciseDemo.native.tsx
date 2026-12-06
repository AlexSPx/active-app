import { useCadenceColors } from '../../../components/ui/useCadenceColors'
import { Asset } from 'expo-asset'
import { useEffect, useState } from 'react'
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

export function ExerciseDemo({ exerciseId, exerciseName, height = 248 }: ExerciseDemoProps) {
  const { background, foreground } = useCadenceColors()
  const [localUri, setLocalUri] = useState<string | null | undefined>(cachedDemoUri)
  const reduceMotion = useReducedMotion()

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

  if (localUri === null) return <UiText accessibilityRole="alert">The demo could not load.</UiText>
  if (!localUri) return <UiText accessibilityLiveRegion="polite">Loading demo…</UiText>

  const demoHash = `mode=app&exercise=${encodeURIComponent(exerciseId)}&surface=${encodeURIComponent(background)}&ink=${encodeURIComponent(foreground)}&still=${Number(reduceMotion)}`
  return (
    <WebView
      key={exerciseId}
      accessibilityLabel={`${exerciseName} movement demonstration`}
      source={{ uri: `${localUri}#${demoHash}` }}
      containerStyle={{ flex: 0, height }}
      style={{ backgroundColor: background }}
      allowFileAccess
      allowingReadAccessToURL={localUri}
      originWhitelist={['*']}
      onShouldStartLoadWithRequest={({ url }) => url.split('#')[0] === localUri}
      setSupportMultipleWindows={false}
      scrollEnabled={false}
      onError={() => setLocalUri(null)}
      onRenderProcessGone={() => setLocalUri(null)}
      onContentProcessDidTerminate={() => setLocalUri(null)}
    />
  )
}
