import { Link } from 'expo-router'
import { useRef, useState } from 'react'
import { Image, Pressable, ScrollView, View } from 'react-native'
import { Button, UiText } from '../../../components/ui/Controls'
import { ChevronRight, ScrollText, ShieldCheck } from '../../../components/ui/icons'
import { useCadenceColors } from '../../../components/ui/useCadenceColors'
import { useAuthStore } from '../../../stores/authStore'
import { useUpdateUser } from '../../settings'
import { launchFacade } from '../../launch/launchFacade'
import { SelectionMark } from './SelectionMark'
import { SetupArt } from './SetupArt'

const documents = [
  { title: 'Terms of Service', href: '/legal/terms-of-service', Icon: ScrollText },
  { title: 'Privacy Policy', href: '/legal/privacy-policy', Icon: ShieldCheck },
] as const

export default function LocalProfileRegistration() {
  const colors = useCadenceColors()
  const { user } = useAuthStore()
  const { updateUserProfile, isUpdating } = useUpdateUser()
  const [accepted, setAccepted] = useState(false)
  const [failed, setFailed] = useState(false)
  const saving = useRef(false)
  const agree = 'I agree to the Terms of Service and Privacy Policy.'
  const proceed = async () => {
    if (!accepted || saving.current || !user) return
    saving.current = true
    setFailed(false)
    try {
      const saved = await updateUserProfile(
        launchFacade.onboarding.createProfileUpdate({
          username: user.username ?? '',
          firstName: user.firstName ?? '',
          lastName: user.lastName ?? '',
          timezone: user.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
          notificationFrequency: 0,
        })
      )
      if (saved) return
      setFailed(true)
    } catch {
      setFailed(true)
    } finally {
      saving.current = false
    }
  }
  return (
    <View className="mx-auto w-full max-w-[460px] flex-1 px-page pb-field">
      <ScrollView
        contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', paddingVertical: 12 }}
        showsVerticalScrollIndicator={false}
      >
        <View className="flex-row items-center justify-center gap-2">
          <Image
            source={require('../../../assets/icons/splash-icon-light.png')}
            style={{ width: 32, height: 32 }}
          />
          <UiText textRole="bodyEmphasis">Active</UiText>
        </View>
        <View className="my-field gap-compact">
          <SetupArt kind="agreement" />
          <UiText accessibilityRole="header" textRole="screenTitle" className="text-center">
            Welcome to Active
          </UiText>
          <UiText textRole="bodyMuted" className="text-center">
            Plan workouts and track your progress without an account. Your training data stays on
            this device.
          </UiText>
        </View>
        <View className="overflow-hidden rounded-card bg-surface px-field">
          {documents.map(({ title, href, Icon }, i) => (
            <Link key={href} href={href} asChild>
              <Pressable
                accessibilityRole="link"
                className={`min-h-[52px] flex-row items-center gap-field active:bg-raised ${i ? 'border-t border-divider' : ''}`}
              >
                <Icon size={20} color={colors.accent} aria-hidden />
                <UiText textRole="bodyEmphasis" className="flex-1">
                  {title}
                </UiText>
                <ChevronRight size={18} color={colors.muted} aria-hidden />
              </Pressable>
            </Link>
          ))}
        </View>
        <Pressable
          accessibilityRole="checkbox"
          accessibilityLabel={agree}
          accessibilityState={{ checked: accepted }}
          disabled={isUpdating}
          onPress={() => setAccepted((v) => !v)}
          className="my-field min-h-12 flex-row items-center"
        >
          <View aria-hidden>
            <SelectionMark checked={accepted} />
          </View>
          <UiText textRole="body" className="flex-1">
            {agree}
          </UiText>
        </Pressable>
        <UiText textRole="caption" className="text-center">
          Back up in Settings before uninstalling.
        </UiText>
      </ScrollView>
      {failed && (
        <UiText textRole="bodyDestructive" accessibilityRole="alert">
          Couldn’t save your profile. Please try again.
        </UiText>
      )}
      <Button
        shape="pill"
        loading={isUpdating}
        disabled={!accepted || !user || isUpdating}
        onPress={proceed}
      >
        Continue
      </Button>
    </View>
  )
}
