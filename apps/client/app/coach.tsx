import { useLocalSearchParams } from 'expo-router'
import { CoachScreen } from '../features/coach/components/CoachScreen'

export default function CoachRoute() {
  const { setupPrompt } = useLocalSearchParams<{ setupPrompt?: string }>()
  return <CoachScreen setupPrompt={setupPrompt} />
}
