import { Slot, Stack } from 'expo-router'
import { Platform } from 'react-native'
import { useTabHeaderOptions } from '../../../navigation/useTabHeaderOptions'

export default function ExercisesLayout() {
  const options = useTabHeaderOptions()
  if (Platform.OS !== 'ios') return <Slot />
  return (
    <Stack screenOptions={options}>
      <Stack.Screen name="index" options={{ title: 'Exercises' }} />
    </Stack>
  )
}
