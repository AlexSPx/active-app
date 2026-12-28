import { useState } from 'react'
import { useRouter } from 'expo-router'
import { ScrollView, View } from 'react-native'
import { Sparkles } from 'lucide-react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Button, UiText } from '../../components/ui/Controls'
import { CalendarCheck, Dumbbell } from '../../components/ui/icons'
import { useCadenceColors } from '../../components/ui/useCadenceColors'
import { progressionOnly } from '../../../../coach/src/runtime/modelManifest'
import { SelectionMark } from '../../features/onboarding/components/SelectionMark'
import { SetupArt } from '../../features/onboarding/components/SetupArt'

const choices = [
  {
    id: 'workout',
    title: 'Workout',
    description: 'Save exercises, sets and reps for one session.',
    Icon: Dumbbell,
  },
  {
    id: 'routine',
    title: 'Routine',
    description: 'Organize workouts into a flexible week or a repeating cycle.',
    Icon: CalendarCheck,
  },
] as const

export default function FirstPlan() {
  const [choice, select] = useState<'workout' | 'routine'>('workout')
  const router = useRouter()
  const colors = useCadenceColors()
  const routine = choice === 'routine'
  return (
    <SafeAreaView edges={['top']} style={{ flex: 1 }}>
      <View className="mx-auto w-full max-w-[460px] flex-1 px-page pb-field">
        <View className="flex-row items-center justify-between">
          <UiText textRole="bodyEmphasis">Active</UiText>
          <Button
            variant="ghost"
            density="compact"
            className="min-h-12"
            onPress={() => router.replace('/onboarding/notifications')}
          >
            Skip
          </Button>
        </View>
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', paddingVertical: 12 }}
        >
          <UiText accessibilityRole="header" textRole="screenTitle">
            What will you build?
          </UiText>
          <UiText textRole="bodyMuted" className="mt-compact">
            Start with one workout or plan how you’ll train over time.
          </UiText>
          <View className="my-field">
            <SetupArt kind={choice} />
          </View>
          <View className="gap-1" accessibilityRole="radiogroup" accessibilityLabel="Plan type">
            {choices.map(({ id, title, description, Icon }, i) => {
              const checked = choice === id
              return (
                <Button
                  key={id}
                  accessibilityRole="radio"
                  accessibilityLabel={title}
                  accessibilityHint={description}
                  accessibilityState={{ checked }}
                  onPress={() => select(id)}
                  shape={i ? 'cardBottom' : 'cardTop'}
                  density="none"
                  variant={checked ? 'selected' : 'surface'}
                  className="flex-row items-center gap-2 py-3 pl-3"
                >
                  <Icon
                    size={22}
                    color={checked ? colors.onSecondaryContainer : colors.muted}
                    aria-hidden
                  />
                  <View className="min-w-0 flex-1">
                    <UiText
                      textRole="bodyEmphasis"
                      style={{ color: checked ? colors.onSecondaryContainer : colors.foreground }}
                    >
                      {title}
                    </UiText>
                    <UiText
                      textRole="caption"
                      style={{ color: checked ? colors.onSecondaryContainer : colors.muted }}
                    >
                      {description}
                    </UiText>
                  </View>
                  <View aria-hidden>
                    <SelectionMark checked={checked} radio />
                  </View>
                </Button>
              )
            })}
          </View>
        </ScrollView>
        <View className="gap-2">
          {!progressionOnly && (
            <Button
              shape="pill"
              className="flex-row gap-2"
              onPress={() =>
                router.push({ pathname: '/onboarding/coach', params: { kind: choice } })
              }
            >
              <Sparkles size={19} color={colors.onAccent} aria-hidden />
              <UiText textRole="buttonOnAccent">Build with AI Coach</UiText>
            </Button>
          )}
          <Button
            shape="pill"
            variant={progressionOnly ? 'primary' : 'secondary'}
            onPress={() =>
              router.push(
                routine
                  ? { pathname: '/routines/new', params: { onboarding: '1' } }
                  : { pathname: '/workouts/new', params: { returnTo: 'onboarding' } }
              )
            }
          >
            Build it myself
          </Button>
        </View>
      </View>
    </SafeAreaView>
  )
}
