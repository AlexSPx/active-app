import { Stack, useRouter } from 'expo-router'
import { Pressable } from 'react-native'
import { WorkoutDetailView } from '../../features/workouts/components/WorkoutDetailView'
import { useWorkoutDetail } from '../../features/workouts/hooks/useWorkoutDetail'
import { Button, UiText } from '../../components/ui/Controls'
import { ArrowLeft, Pencil } from '../../components/ui/icons'
import { useCadenceColors } from '../../components/ui/useCadenceColors'

export default function WorkoutDetailScreen() {
  const detail = useWorkoutDetail()
  const router = useRouter()
  const colors = useCadenceColors()

  return (
    <>
      <Stack.Screen
        options={{
          title: 'Workout',
          headerTitleAlign: 'left',
          headerTitleStyle: {
            fontFamily: 'DM Sans Semibold',
            fontSize: 23,
            color: colors.foreground,
          },
          headerBackVisible: false,
          headerLeft: () => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Back"
              onPress={() => {
                if (router.canGoBack?.()) router.back()
                else router.replace('/(tabs)/(workouts)')
              }}
              className="size-touch -ml-2 items-center justify-center rounded-full active:bg-raised"
            >
              <ArrowLeft size={21} color={colors.foreground} aria-hidden />
            </Pressable>
          ),
          headerShadowVisible: false,
          headerStyle: { backgroundColor: colors.background },
          headerTintColor: colors.foreground,
          headerRight: detail.workout
            ? () => (
                <Button
                  variant="ghost"
                  density="compact"
                  accessibilityLabel="Edit workout"
                  onPress={detail.editWorkout}
                  className="flex-row gap-compact"
                >
                  <Pencil size={15} color={colors.accent} aria-hidden />
                  <UiText textRole="captionEmphasis">Edit</UiText>
                </Button>
              )
            : undefined,
        }}
      />
      <WorkoutDetailView {...detail} />
    </>
  )
}
