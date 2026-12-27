import type { ScrollViewInstance } from 'react-native'
import { useTabContentInset } from '../../navigation/TabContentInset'
import { useCallback, useRef } from 'react'
import { Alert, ScrollView, View } from 'react-native'
import { Link, useFocusEffect } from 'expo-router'
import {
  Bell,
  ChevronRight,
  Clock3,
  Database,
  Dumbbell,
  Globe2,
  Library,
  LogOut,
  Palette,
  Ruler,
  ScrollText,
  ShieldCheck,
  UserRound,
} from '../../components/ui/icons'
import * as Application from 'expo-application'
import Constants from 'expo-constants'
import { useAuth } from '../../contexts/AuthContext'
import { launchFacade } from '../../features/launch/launchFacade'
import { Button, SettingsGroup, SettingsRow, UiText } from '../../components/ui/Controls'
import { useCadenceColors } from '../../components/ui/useCadenceColors'
import { useSettingsStore } from '../../features/settings/stores/settingsStore'
import { materialVariants } from '../../features/settings/appearance/palettes'

function SettingValue({ value }: { value?: string | null }) {
  const colors = useCadenceColors()
  return (
    <View className="max-w-[40%] flex-row items-center gap-2">
      {value && (
        <UiText textRole="caption" className="shrink">
          {value}
        </UiText>
      )}
      <ChevronRight size={15} color={colors.muted} aria-hidden />
    </View>
  )
}

export default function SettingsMenuScreen() {
  const bottomInset = useTabContentInset()
  const scrollViewRef = useRef<ScrollViewInstance>(null)
  const localProfile = launchFacade.auth.getStartupPlan().kind === 'local-profile'
  const { logout, user } = useAuth()
  const colors = useCadenceColors()
  const place = useSettingsStore((state) => state.trainingPreferences.place)
  const zone = useSettingsStore((state) => state.timeZone)
  const timer = useSettingsStore((state) =>
    state.restTimerEnabled ? `${state.restTimerDefaultSeconds}s` : 'Off'
  )
  const scheme = useSettingsStore((state) => state.colorScheme)
  const appearance =
    scheme === 'device'
      ? 'Wallpaper'
      : (materialVariants.find((option) => option.value === scheme)?.label ?? 'Vibrant')
  const account = launchFacade.settings.menuAccount(user)
  const version = Application.nativeApplicationVersion || Constants.expoConfig?.version || 'Unknown'
  const confirmSignOut = () =>
    Alert.alert('Sign out of Active?', 'You’ll need to sign in again to access your account.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign out',
        onPress: () => {
          void logout()
        },
      },
    ])

  useFocusEffect(
    useCallback(() => {
      scrollViewRef.current?.scrollTo({ y: 0, animated: false })
    }, [])
  )

  return (
    <View className="flex-1 bg-background">
      <ScrollView
        ref={scrollViewRef}
        className="flex-1"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: bottomInset }}
      >
        <View className="w-full max-w-[720px] self-center gap-4 px-page py-2">
          <Link href={launchFacade.settings.profileRoute() as any} asChild>
            <SettingsRow
              title={account.name}
              description={account.email || undefined}
              accessibilityLabel={account.accessibilityLabel}
              icon={<UserRound size={18} color={colors.foreground} />}
              trailing={<SettingValue />}
            />
          </Link>

          <SettingsGroup title="Training">
            {localProfile && (
              <Link href="/settings/training-location" asChild>
                <SettingsRow
                  title="Location and equipment"
                  icon={<Library size={18} color={colors.foreground} />}
                  trailing={<SettingValue value={place} />}
                />
              </Link>
            )}
            <Link href="/settings/coach-memory" asChild>
              <SettingsRow
                title="Coach memory"
                icon={<UserRound size={18} color={colors.foreground} />}
                trailing={<SettingValue />}
              />
            </Link>
            <Link href="/settings/body" asChild>
              <SettingsRow
                title="Body measurements"
                icon={<Ruler size={18} color={colors.foreground} />}
                trailing={<SettingValue />}
              />
            </Link>
            <Link href="/settings/rest-timer" asChild>
              <SettingsRow
                title="Rest timer"
                icon={<Clock3 size={18} color={colors.foreground} />}
                trailing={<SettingValue value={timer} />}
              />
            </Link>
            <Link href="/settings/workout-logging" asChild>
              <SettingsRow
                title="Workout logging"
                icon={<Dumbbell size={18} color={colors.foreground} />}
                trailing={<SettingValue />}
              />
            </Link>
          </SettingsGroup>

          <SettingsGroup title="Preferences">
            <Link href="/settings/theme" asChild>
              <SettingsRow
                title="Appearance"
                icon={<Palette size={18} color={colors.foreground} />}
                trailing={<SettingValue value={appearance} />}
              />
            </Link>
            {!localProfile && (
              <Link href="/settings/time-zone" asChild>
                <SettingsRow
                  title="Time zone"
                  icon={<Globe2 size={18} color={colors.foreground} />}
                  trailing={<SettingValue value={zone.split('/').pop()?.replaceAll('_', ' ')} />}
                />
              </Link>
            )}
            <Link href="/settings/permissions" asChild>
              <SettingsRow
                title="Permissions"
                icon={<Bell size={18} color={colors.foreground} />}
                trailing={<SettingValue />}
              />
            </Link>
          </SettingsGroup>

          {localProfile && (
            <SettingsGroup title="Data">
              <Link href="/settings/backup" asChild>
                <SettingsRow
                  title="Backup and restore"
                  icon={<Database size={18} color={colors.foreground} />}
                  trailing={<SettingValue />}
                />
              </Link>
              <Link href="/settings/data" asChild>
                <SettingsRow
                  title="Data on this device"
                  icon={<Database size={18} color={colors.foreground} />}
                  trailing={<SettingValue />}
                />
              </Link>
            </SettingsGroup>
          )}

          <SettingsGroup title="About">
            <Link href="/settings/about" asChild>
              <SettingsRow
                title="About Active"
                icon={<Library size={18} color={colors.foreground} />}
                trailing={<SettingValue />}
              />
            </Link>
          </SettingsGroup>

          <SettingsGroup title="Legal">
            <Link href="/legal/privacy-policy" asChild>
              <SettingsRow
                title="Privacy policy"
                icon={<ShieldCheck size={18} color={colors.foreground} />}
                trailing={<SettingValue />}
              />
            </Link>
            <Link href="/legal/terms-of-service" asChild>
              <SettingsRow
                title="Terms of service"
                icon={<ScrollText size={18} color={colors.foreground} />}
                trailing={<SettingValue />}
              />
            </Link>
          </SettingsGroup>

          {account.signOutAction && (
            <Button variant="ghost" className="self-start" onPress={confirmSignOut}>
              <View className="flex-row items-center gap-compact">
                <LogOut size={20} color={colors.muted} />
                <UiText textRole="bodyMuted">{account.signOutAction.label}</UiText>
              </View>
            </Button>
          )}
          <UiText textRole="caption">Active · Version {version}</UiText>
        </View>
      </ScrollView>
    </View>
  )
}
