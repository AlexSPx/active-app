import Constants from 'expo-constants'
import { progressionOnly } from './runtime/modelManifest'

export function isCoachAvailable(): boolean {
  const availability = Constants.expoConfig?.extra?.coachAvailability
  return progressionOnly || availability === 'promoted' || (availability === 'development' && __DEV__)
}
