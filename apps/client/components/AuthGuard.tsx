import { useAuth } from '../contexts/AuthContext'
import { RootLayoutNav } from '../components/RootLayoutNav'
import { type ReactNode, useEffect, useRef } from 'react'
import { useRouter, useSegments, useRootNavigationState } from 'expo-router'
import { View } from 'react-native'
import { initializeAuth, useAuthStore } from '../stores/authStore'
import { launchFacade } from '../features/launch/launchFacade'
import { Button, UiText } from './ui/Controls'
import { LoadingSpinner } from './ui/LoadingSpinner'

function RecoveryScreen({
  title,
  message,
  actionLabel,
  onAction,
}: {
  title: string
  message: string
  actionLabel: string
  onAction: () => void
}) {
  return (
    <View className="flex-1 items-center justify-center bg-background p-page">
      <View className="w-full max-w-[480px] items-center gap-field">
        <UiText accessibilityRole="header" textRole="screenTitle" className="text-center">
          {title}
        </UiText>
        <UiText textRole="bodyMuted" className="text-center">
          {message}
        </UiText>
        <Button className="w-full" onPress={onAction}>
          {actionLabel}
        </Button>
      </View>
    </View>
  )
}

function LoadingScreen({ text }: { text?: string }) {
  return (
    <View className="flex-1 items-center justify-center bg-background">
      <LoadingSpinner text={text} />
    </View>
  )
}

function AuthRedirectEffect() {
  const { isAuthenticated, user } = useAuth()
  const isStartupReady = useAuthStore((state) => state.isStartupReady)
  const isProfileTransitioning = useAuthStore((state) => state.isProfileTransitioning)
  const profileOwnerId = useAuthStore((state) => state.profileOwnerId)
  const router = useRouter()
  const segments = useSegments()
  const routeSegments: readonly string[] = segments
  const navigationState = useRootNavigationState()
  const registeringOwner = useRef<string | null>(null)

  useEffect(() => {
    // Wait until the root navigation is mounted to avoid navigating before mount
    if (!navigationState?.key || !isStartupReady || isProfileTransitioning) return

    const destination = launchFacade.auth.resolveDestination({
      isAuthenticated,
      user,
      profileOwnerId,
      firstSegment: routeSegments[0],
      secondSegment: routeSegments[1],
      thirdSegment: routeSegments[2],
    })
    if (routeSegments[0] !== 'welcome') registeringOwner.current = null
    else if (
      user &&
      !user.registrationCompleted &&
      launchFacade.auth.getStartupPlan().kind === 'local-profile'
    ) {
      registeringOwner.current = profileOwnerId
    }
    if (
      destination === '/(tabs)' &&
      registeringOwner.current !== null &&
      registeringOwner.current === profileOwnerId &&
      user?.registrationCompleted
    ) {
      router.replace('/onboarding')
    } else if (destination) router.replace(destination)
  }, [
    isAuthenticated,
    isStartupReady,
    isProfileTransitioning,
    segments,
    navigationState?.key,
    profileOwnerId,
    router,
    user,
  ])

  return null
}

export function AuthGuard({
  holdSplashForStartup = false,
}: { holdSplashForStartup?: boolean } = {}) {
  const { isAuthenticated, user, isLoading } = useAuth()
  const isStartupReady = useAuthStore((state) => state.isStartupReady)
  const startupError = useAuthStore((state) => state.startupError)
  const isDeviceDataErasing = useAuthStore((state) => state.isDeviceDataErasing)
  const deviceDataEraseError = useAuthStore((state) => state.deviceDataEraseError)
  const retryDeviceDataErase = useAuthStore((state) => state.eraseDeviceData)
  const logoutRetryRequired = useAuthStore((state) => state.logoutRetryRequired)
  const authError = useAuthStore((state) => state.error)
  const retryLogout = useAuthStore((state) => state.logout)
  const isProfileTransitioning = useAuthStore((state) => state.isProfileTransitioning)
  const isProfileLoading = useAuthStore((state) => state.isProfileLoading)
  const retryProfile = useAuthStore((state) => state.fetchUser)

  let content: ReactNode
  if (isDeviceDataErasing) {
    content = deviceDataEraseError ? (
      <RecoveryScreen
        title="Data erase needs to be retried"
        message={deviceDataEraseError}
        actionLabel="Retry clearing this device"
        onAction={() => void retryDeviceDataErase().catch(() => {})}
      />
    ) : (
      <LoadingScreen text="Clearing data on this device…" />
    )
  } else if (!isStartupReady || isAuthenticated == null || (isLoading && !isAuthenticated)) {
    content = holdSplashForStartup ? <View className="flex-1 bg-background" /> : <LoadingScreen />
  } else if (logoutRetryRequired) {
    content = (
      <RecoveryScreen
        title="Sign-out needs to be retried"
        message={authError || 'We couldn’t finish signing out. Please try again.'}
        actionLabel="Retry sign out"
        onAction={() => void retryLogout()}
      />
    )
  } else if (startupError) {
    content = (
      <RecoveryScreen
        title="Local data needs to be restored"
        message={startupError}
        actionLabel="Retry"
        onAction={() => void initializeAuth(true)}
      />
    )
  } else if (isProfileTransitioning) {
    content = <LoadingScreen />
  } else if (isAuthenticated && !user) {
    content = isProfileLoading ? (
      <LoadingScreen text="Restoring your profile…" />
    ) : (
      <RecoveryScreen
        title="Your sign-in is saved"
        message="We couldn’t load your profile. Check your connection and try again."
        actionLabel="Retry"
        onAction={() => void retryProfile().catch(() => {})}
      />
    )
  } else {
    content = <RootLayoutNav />
  }

  return (
    <>
      <AuthRedirectEffect />
      {content}
    </>
  )
}
