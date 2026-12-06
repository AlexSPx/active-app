import { useCadenceColors } from '../../../components/ui/useCadenceColors'
import { Asset } from 'expo-asset'
import { exerciseDemoAsset } from '../../../assets/exercise-animations'
import type { ExerciseDemoProps } from './ExerciseDemo.types'

export function preloadExerciseDemo() {
  const { uri } = Asset.fromModule(exerciseDemoAsset)
  if (
    Array.from(document.querySelectorAll<HTMLLinkElement>('link[rel="prefetch"]')).some(
      (link) => link.getAttribute('href') === uri
    )
  )
    return

  const link = document.createElement('link')
  link.rel = 'prefetch'
  link.href = uri
  document.head.append(link)
}

export function ExerciseDemo({ exerciseId, exerciseName, height = 248 }: ExerciseDemoProps) {
  const { background, foreground } = useCadenceColors()
  const { uri } = Asset.fromModule(exerciseDemoAsset)
  return (
    <iframe
      key={exerciseId}
      title={`${exerciseName} movement demonstration`}
      src={`${uri}#mode=app&exercise=${encodeURIComponent(exerciseId)}&surface=${encodeURIComponent(background)}&ink=${encodeURIComponent(foreground)}`}
      sandbox="allow-scripts"
      tabIndex={-1}
      style={{
        width: '100%',
        height,
        display: 'block',
        border: 0,
        pointerEvents: 'none',
        backgroundColor: background,
      }}
    />
  )
}
