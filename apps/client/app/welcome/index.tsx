import LocalProfileRegistration from '../../features/onboarding/components/LocalProfileRegistration'
import { launchFacade } from '../../features/launch/launchFacade'
import { useRouter } from 'expo-router'
import { Image, Platform, ScrollView, useColorScheme, View } from 'react-native'
import Svg, { Circle, G, Path, Rect } from 'react-native-svg'
import { BarChart2, Calendar, Dumbbell } from '../../components/ui/icons'
import { Button, UiText } from '../../components/ui/Controls'
import { useCadenceColors } from '../../components/ui/useCadenceColors'
import { WorkOSSignInButton } from '../../components/WorkOSSignInButton'
import { useSettingsStore } from '../../features/settings'

const benefits = [
  { title: 'Plan your week', Icon: Calendar },
  { title: 'Log weights and reps', Icon: Dumbbell },
  { title: 'See your progress', Icon: BarChart2 },
]

function WelcomeIllustration() {
  const colors = useCadenceColors()
  return (
    <View
      className="w-full max-w-[340px] self-center overflow-hidden rounded-full bg-secondary-container"
      style={{ aspectRatio: 310 / 184 }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Svg width="100%" height="100%" viewBox="0 0 310 184">
        <Circle cx={238} cy={122} r={115} fill={colors.featuredDivider} />
        <Path
          d="M-10 159 Q90 25 165 152 T330 75"
          stroke={colors.background}
          fill="none"
          strokeWidth={4}
          strokeDasharray="7 7"
        />
        <G transform="translate(155 92) rotate(-23)" fill={colors.accent}>
          <Rect x={-125} y={-10} width={250} height={20} rx={8} />
          {[-1, 1].map((side) => (
            <G key={side} transform={`scale(${side} 1)`}>
              <Rect x={51} y={-60} width={35} height={120} rx={15} />
              <Rect
                x={89}
                y={-43}
                width={23}
                height={86}
                rx={11}
                fill={colors.accent}
                opacity={0.75}
              />
              <Rect
                x={58}
                y={-48}
                width={6}
                height={39}
                rx={3}
                fill={colors.onAccent}
                opacity={0.65}
              />
            </G>
          ))}
          <Path
            stroke={colors.onAccent}
            strokeWidth={3}
            d="M-24 8l8-16M-8 8L0-8M8 8l8-16M24 8l8-16"
          />
        </G>
        <Path fill={colors.accent} d="M76 17Q76 40 99 40Q76 40 76 63Q76 40 53 40Q76 40 76 17" />
        <Path
          fill={colors.onAccent}
          d="M242 118Q242 137 261 137Q242 137 242 156Q242 137 223 137Q242 137 242 118"
        />
      </Svg>
    </View>
  )
}

export default function WelcomeHome() {
  return launchFacade.auth.getStartupPlan().kind === 'local-profile' ? (
    <LocalProfileRegistration />
  ) : (
    <AccountWelcome />
  )
}

function AccountWelcome() {
  const router = useRouter()
  const colors = useCadenceColors()
  const colorScheme = useColorScheme()
  const theme = useSettingsStore((s) => s.theme)
  const isDark = theme === 'system' ? colorScheme === 'dark' : theme === 'dark'
  return (
    <View className="flex-1 bg-background">
      <ScrollView className="flex-1" showsVerticalScrollIndicator={false}>
        <View className="mx-auto w-full max-w-[420px] gap-section px-page py-page">
          <View className="flex-row items-center gap-2">
            <Image
              source={
                isDark
                  ? require('../../assets/icons/splash-icon-dark.png')
                  : require('../../assets/icons/splash-icon-light.png')
              }
              style={{ width: 32, height: 32 }}
              accessible={false}
            />
            <UiText textRole="bodyEmphasis">Active</UiText>
          </View>
          <WelcomeIllustration />
          <View className="gap-field">
            <UiText
              accessibilityRole="header"
              textRole="screenTitle"
              className="text-center"
              style={{ fontSize: 39, lineHeight: 43, letterSpacing: -1.4 }}
            >
              Good things{'\n'}take reps.
            </UiText>
            <UiText textRole="bodyMuted" className="text-center">
              {Platform.OS === 'web'
                ? 'Keep your routines and workouts together.'
                : 'Keep your routines and workouts together on this device.'}
            </UiText>
          </View>
          <View className="gap-4">
            {benefits.map(({ title, Icon }) => (
              <View key={title} className="flex-row items-center gap-4">
                <Icon size={24} color={colors.accent} aria-hidden />
                <UiText textRole="bodyEmphasis" className="flex-1">
                  {title}
                </UiText>
              </View>
            ))}
          </View>
        </View>
      </ScrollView>
      <View className="mx-auto w-full max-w-[420px] gap-field px-page pb-page pt-compact">
        <Button
          shape="pill"
          className="min-h-[52px] w-full"
          onPress={() => router.push('/welcome/register')}
          accessibilityLabel="Get started"
        >
          <UiText textRole="buttonOnAccent">Get started</UiText>
        </Button>
        {Platform.OS === 'web' ? <WorkOSSignInButton label="I already have an account" /> : null}
      </View>
    </View>
  )
}
