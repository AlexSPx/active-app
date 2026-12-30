import { Platform } from 'react-native'
import { ExerciseCollectionScreen } from '../../../features/exercises/components/ExerciseCollectionScreen'

export default function ExercisesPage() {
  return <ExerciseCollectionScreen nativeSearch={Platform.OS === 'ios'} />
}
