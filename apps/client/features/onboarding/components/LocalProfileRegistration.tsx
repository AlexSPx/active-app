import type { ScrollViewInstance } from 'react-native'
import { useEffect, useRef, useState } from 'react'
import { Link, useRouter } from 'expo-router'
import {
  BackHandler,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  View,
} from 'react-native'
import {
  Bell,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Dumbbell,
  ShieldCheck,
  UserRound,
} from '../../../components/ui/icons'
import { Button, TextField, UiText } from '../../../components/ui/Controls'
import { useCadenceColors } from '../../../components/ui/useCadenceColors'
import NotificationPermissions from '../../../components/NotificationPermissions'
import { useUpdateUser } from '../../settings'
import { launchFacade } from '../../launch/launchFacade'
import { Sparkles } from 'lucide-react-native'
import { TrainingSteps } from './TrainingSteps'
import {
  registrationSteps,
  useRegistrationController,
  type RegistrationStep,
} from '../useRegistrationController'
import { useAuthStore } from '../../../stores/authStore'

const stepTitles = {
  agreement: 'Your local profile',
  equipment: 'Where do you train?',
  personal: 'About you',
  logging: 'Between sets',
  notifications: 'Rest alerts and reminders',
  coach: 'Meet your AI Coach',
} as const

const progressLabels = {
  agreement: 'Terms',
  equipment: 'Equipment',
  personal: 'Personal details',
  logging: 'Workout logging',
  notifications: 'Notifications',
  coach: 'AI Coach',
} as const

const badges: Record<RegistrationStep, typeof ShieldCheck | typeof Sparkles> = {
  agreement: ShieldCheck,
  equipment: Dumbbell,
  personal: UserRound,
  logging: Clock3,
  notifications: Bell,
  coach: Sparkles,
}

export default function LocalProfileRegistration() {
  const router = useRouter()
  const colors = useCadenceColors()
  const { user } = useAuthStore()
  const registration = useRegistrationController(user)
  const { updateUserProfile, isUpdating } = useUpdateUser()
  const [saveError, setSaveError] = useState<string | null>(null)
  const saveInProgress = useRef(false)
  const scrollRef = useRef<ScrollViewInstance>(null)
  const backRef = useRef(registration.back)
  backRef.current = registration.back

  useEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: false })
  }, [registration.step])

  useEffect(() => {
    if (Platform.OS !== 'android' || !BackHandler?.addEventListener) return
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      setSaveError(null)
      return backRef.current()
    })
    return () => subscription.remove()
  }, [])

  const previousStep = registrationSteps[registration.stepIndex - 1]
  const backLabel = previousStep ? progressLabels[previousStep] : 'Welcome'
  const Badge = badges[registration.step]
  const coachStep = registration.step === 'coach'
  const lastStep = registration.stepIndex === registration.stepCount - 1
  const goBack = () => {
    setSaveError(null)
    if (registration.back()) return
    if (router.canGoBack()) router.back()
    else router.replace('/welcome')
  }

  const continueSetup = async (openCoach = false, quick = false) => {
    const result = quick ? await registration.quickStart() : await registration.next()
    if (result.kind !== 'complete') return
    if (saveInProgress.current) return

    saveInProgress.current = true
    setSaveError(null)
    try {
      const values = result.values
      const update = launchFacade.onboarding.createProfileUpdate({
        username: values.username?.trim() ?? '',
        firstName: values.firstName ?? '',
        lastName: values.lastName ?? '',
        timezone: values.timezone,
        notificationFrequency: values.notificationFrequency,
      })
      const saved = await updateUserProfile(update, {
        trainingPreferences: registration.training,
        showRir: registration.showRir,
        restTimerEnabled: registration.restSeconds > 0,
        ...(registration.restSeconds ? { restTimerDefaultSeconds: registration.restSeconds } : {}),
      })
      if (!saved) {
        setSaveError('Your profile could not be saved. Your answers are still here; try again.')
        return
      }
      router.replace('/(tabs)')
      if (openCoach && coachStep) router.push('/coach')
    } catch {
      setSaveError('Your profile could not be saved. Your answers are still here; try again.')
    } finally {
      saveInProgress.current = false
    }
  }

  const clearSaveError = () => setSaveError(null)

  return (
    <KeyboardAvoidingView
      className="flex-1 bg-background"
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <View className="flex-1 bg-background">
        <ScrollView
          ref={scrollRef}
          className="flex-1"
          contentContainerStyle={{ flexGrow: 1 }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View className="mx-auto w-full max-w-[480px] flex-1 px-page pb-section pt-compact">
            <View className="h-12 flex-row items-center justify-between gap-field">
              <View className="flex-1 items-start">
                <Button
                  variant="ghost"
                  density="none"
                  className="min-h-[44px] self-start"
                  accessibilityLabel={`Back to ${backLabel}`}
                  onPress={goBack}
                >
                  <View className="flex-row items-center gap-compact">
                    <ChevronLeft size={18} color={colors.accent} aria-hidden />
                    <UiText textRole="captionEmphasis">Back</UiText>
                  </View>
                </Button>
              </View>
              <UiText textRole="caption">
                {registration.stepIndex + 1} of {registration.stepCount}
              </UiText>
              <View className="flex-1 items-end" />
            </View>

            <View className="mb-section mt-compact">
              <View
                className="mb-compact flex-row gap-compact"
                accessibilityRole="progressbar"
                accessibilityLabel="Profile setup progress"
                accessibilityValue={{
                  min: 1,
                  max: registration.stepCount,
                  now: registration.stepIndex + 1,
                  text: `Step ${registration.stepIndex + 1} of ${registration.stepCount}`,
                }}
              >
                {Array.from({ length: registration.stepCount }, (_, index) => (
                  <View
                    key={index}
                    className={`h-[6px] flex-1 rounded-full ${index <= registration.stepIndex ? 'bg-accent' : 'bg-divider'}`}
                  />
                ))}
              </View>
            </View>

            <View className="gap-field">
              <View
                className="h-[70px] w-[70px] items-center justify-center rounded-[25px] bg-featured"
                style={{ transform: [{ rotate: '-8deg' }] }}
              >
                <Badge size={36} color={colors.featuredMuted} aria-hidden />
              </View>
              <UiText
                accessibilityRole="header"
                textRole="screenTitle"
                style={{ fontSize: 31, lineHeight: 35, letterSpacing: -1 }}
              >
                {stepTitles[registration.step]}
              </UiText>
              <TrainingSteps registration={registration} />

              {registration.step === 'agreement' && (
                <>
                  <UiText textRole="bodyMuted">
                    Active saves your profile and workouts on this device. Uninstalling the app can
                    erase them.
                  </UiText>
                  <UiText textRole="body">
                    Go to Settings &gt; Backup and restore to save a copy outside the app before
                    uninstalling or switching devices.
                  </UiText>
                  <View className="mt-field gap-1">
                    <Link href="/legal/terms-of-service" asChild>
                      <Button
                        variant="surface"
                        density="card"
                        shape="cardTop"
                        className="flex-row justify-between"
                      >
                        <UiText textRole="bodyEmphasis">Terms of Service</UiText>
                        <ChevronRight size={20} aria-hidden />
                      </Button>
                    </Link>
                    <Link href="/legal/privacy-policy" asChild>
                      <Button
                        variant="surface"
                        density="card"
                        shape="cardBottom"
                        className="flex-row justify-between"
                      >
                        <UiText textRole="bodyEmphasis">Privacy Policy</UiText>
                        <ChevronRight size={20} aria-hidden />
                      </Button>
                    </Link>
                  </View>
                  <Pressable
                    className="mt-section w-full flex-row items-start gap-field rounded-[16px] bg-surface p-field"
                    accessibilityRole="checkbox"
                    accessibilityLabel="I agree to the Terms of Service and Privacy Policy."
                    accessibilityState={{ checked: registration.agreementAccepted }}
                    onPress={() =>
                      registration.setAgreementAccepted(!registration.agreementAccepted)
                    }
                  >
                    <View
                      className={`mt-0.5 h-5 w-5 items-center justify-center rounded-[5px] border ${registration.agreementAccepted ? 'border-accent bg-accent' : 'border-divider bg-background'}`}
                    >
                      {registration.agreementAccepted && (
                        <Check size={14} color={colors.onAccent} aria-hidden />
                      )}
                    </View>
                    <UiText textRole="body" className="flex-1">
                      I agree to the Terms of Service and Privacy Policy.
                    </UiText>
                  </Pressable>
                </>
              )}

              {registration.step === 'personal' && (
                <>
                  <UiText textRole="bodyMuted">
                    Add a name to your training profile. You can leave these fields blank.
                  </UiText>
                  <View className="mt-section overflow-hidden rounded-[18px] bg-surface">
                    <View className="gap-compact p-field">
                      <View className="flex-row items-center justify-between gap-field">
                        <UiText textRole="bodyEmphasis">Username</UiText>
                        <UiText textRole="caption">Optional</UiText>
                      </View>
                      <TextField
                        id="registration-username"
                        backgroundTone="background"
                        accessibilityLabel="Username"
                        accessibilityHint="Optional, up to 50 characters"
                        autoCapitalize="none"
                        autoCorrect={false}
                        maxLength={50}
                        placeholder="e.g. coolrunner123"
                        value={registration.values.username}
                        onChangeText={(value) => {
                          clearSaveError()
                          registration.setUsername(value)
                        }}
                      />
                      {!!registration.errors.username?.message && (
                        <UiText textRole="captionDestructive" accessibilityLiveRegion="polite">
                          {registration.errors.username.message}
                        </UiText>
                      )}
                    </View>
                    <View className="gap-compact border-t border-divider p-field">
                      <View className="flex-row items-center justify-between gap-field">
                        <UiText textRole="bodyEmphasis">First name</UiText>
                        <UiText textRole="caption">Optional</UiText>
                      </View>
                      <TextField
                        id="registration-first-name"
                        backgroundTone="background"
                        accessibilityLabel="First name"
                        accessibilityHint="Optional, up to 50 characters"
                        autoCapitalize="words"
                        maxLength={50}
                        placeholder="e.g. Jane"
                        value={registration.values.firstName}
                        onChangeText={(value) => {
                          clearSaveError()
                          registration.setFirstName(value)
                        }}
                      />
                      {!!registration.errors.firstName?.message && (
                        <UiText textRole="captionDestructive" accessibilityLiveRegion="polite">
                          {registration.errors.firstName.message}
                        </UiText>
                      )}
                    </View>
                    <View className="gap-compact border-t border-divider p-field">
                      <View className="flex-row items-center justify-between gap-field">
                        <UiText textRole="bodyEmphasis">Last name</UiText>
                        <UiText textRole="caption">Optional</UiText>
                      </View>
                      <TextField
                        id="registration-last-name"
                        backgroundTone="background"
                        accessibilityLabel="Last name"
                        accessibilityHint="Optional, up to 50 characters"
                        autoCapitalize="words"
                        maxLength={50}
                        placeholder="e.g. Doe"
                        value={registration.values.lastName}
                        onChangeText={(value) => {
                          clearSaveError()
                          registration.setLastName(value)
                        }}
                      />
                      {!!registration.errors.lastName?.message && (
                        <UiText textRole="captionDestructive" accessibilityLiveRegion="polite">
                          {registration.errors.lastName.message}
                        </UiText>
                      )}
                    </View>
                  </View>
                </>
              )}

              {registration.step === 'notifications' && (
                <>
                  <UiText textRole="bodyMuted">
                    Choose how Active can reach you when your screen is locked. You can change these
                    permissions later in Settings.
                  </UiText>
                  <NotificationPermissions onboarding />
                  <UiText textRole="caption">You can continue without allowing access.</UiText>
                </>
              )}
            </View>
          </View>
        </ScrollView>

        <View className="border-t border-divider px-page pb-4 pt-[14px]">
          <View className="mx-auto w-full max-w-[480px] gap-field">
            {!!saveError && (
              <UiText textRole="captionDestructive" accessibilityLiveRegion="polite" selectable>
                {saveError}
              </UiText>
            )}
            <Button
              shape="pill"
              className="w-full min-h-[52px]"
              disabled={
                isUpdating || (registration.step === 'agreement' && !registration.agreementAccepted)
              }
              loading={isUpdating}
              onPress={() => void continueSetup(coachStep)}
            >
              {isUpdating
                ? 'Saving…'
                : coachStep
                  ? 'Set up Coach'
                  : lastStep
                    ? 'Finish setup'
                    : 'Continue'}
            </Button>
            {coachStep && (
              <Button variant="ghost" disabled={isUpdating} onPress={() => void continueSetup()}>
                Not now
              </Button>
            )}
            {registration.step === 'agreement' && (
              <Button
                variant="secondary"
                disabled={isUpdating || !registration.agreementAccepted}
                onPress={() => void continueSetup(false, true)}
              >
                Start now · set details and reminders later
              </Button>
            )}
          </View>
        </View>
      </View>
    </KeyboardAvoidingView>
  )
}
