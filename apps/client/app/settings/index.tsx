import type { ScrollViewInstance } from 'react-native'
import { useTabContentInset } from '../../navigation/TabContentInset'
import { useCallback, useRef } from 'react'
import { Alert, ScrollView, View, Switch, Pressable } from 'react-native'
import { Link, useFocusEffect } from 'expo-router'
import {
  Bell,
  ChevronRight,
  Database,
  Trash2,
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
import { useSettingsStore } from '../../features/settings/stores/settingsStore'
import { useAuth } from '../../contexts/AuthContext'
import { launchFacade } from '../../features/launch/launchFacade'
import { Button, SettingsGroup, SettingsRow, UiText } from '../../components/ui/Controls'
import { useCadenceColors } from '../../components/ui/useCadenceColors'

export default function SettingsMenuScreen() {
  const bottomInset = useTabContentInset()
  const scrollViewRef = useRef<ScrollViewInstance>(null)
  const localProfile = launchFacade.auth.getStartupPlan().kind === 'local-profile'
  const { logout, user } = useAuth()
  const colors = useCadenceColors()
  const unit = useSettingsStore((s) => s.bodyWeightUnit)
  const setUnit = useSettingsStore((s) => s.setBodyWeightUnit)
  const rir = useSettingsStore((s) => s.showRir)
  const setRir = useSettingsStore((s) => s.setShowRir)
  const restEnabled = useSettingsStore((s) => s.restTimerEnabled)
  const seconds = useSettingsStore((s) => s.restTimerDefaultSeconds)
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
        <View className="w-full max-w-[720px] self-center gap-[22px] px-page pb-page pt-2">
          <Link href={launchFacade.settings.profileRoute() as any} asChild>
            <Button
              variant="ghost"
              shape="card"
              density="compact"
              accessibilityLabel={account.accessibilityLabel}
            >
              <View className="w-full flex-row items-center gap-field">
                <View className="h-touch w-touch items-center justify-center rounded-button bg-raised">
                  <UserRound size={24} color={colors.accent} />
                </View>
                <View className="flex-1 gap-compact">
                  <UiText textRole="sectionHeading">{account.name}</UiText>
                  {localProfile && (
                    <UiText textRole="rowSummary">Training data stays on this device.</UiText>
                  )}
                  {account.email && <UiText textRole="caption">{account.email}</UiText>}
                </View>
                <ChevronRight size={20} color={colors.muted} />
              </View>
            </Button>
          </Link>

          <View className="gap-field">
            <UiText textRole="sectionHeading" accessibilityRole="header">
              Training
            </UiText>
            <View className="gap-card rounded-card bg-surface p-[20px]">
              <View className="gap-compact">
                <UiText textRole="rowTitle">Weight unit</UiText>
                <UiText textRole="rowSummary">Applied to plans, sets, history and progress.</UiText>
              </View>
              <View
                className="flex-row gap-compact"
                accessibilityRole="radiogroup"
                accessibilityLabel="Weight unit"
              >
                {(['kg', 'lb'] as const).map((value) => (
                  <Button
                    key={value}
                    variant={unit === value ? 'primary' : 'ghost'}
                    className="flex-1"
                    accessibilityRole="radio"
                    accessibilityLabel={value}
                    accessibilityState={{ checked: unit === value }}
                    onPress={() => setUnit(value)}
                  >
                    {value}
                  </Button>
                ))}
              </View>
              <View className="min-h-touch flex-row items-center justify-between gap-field border-t border-divider pt-field">
                <UiText textRole="body" className="flex-1">
                  Reps in reserve (RIR)
                </UiText>
                <Switch
                  value={rir}
                  onValueChange={setRir}
                  accessibilityLabel="Reps in reserve (RIR)"
                  accessibilityState={{ checked: rir }}
                  thumbColorClassName="accent-surface"
                  trackColorOnClassName="accent-accent"
                  trackColorOffClassName="accent-raised"
                />
              </View>
              <View className="gap-[6px]">
                <UiText textRole="rowSummary">Rest after each set</UiText>
                <Link href="/settings/rest-timer" asChild>
                  <Pressable
                    className="min-h-action flex-row items-center justify-between gap-compact rounded-control border border-outline bg-field px-field active:bg-raised"
                    accessibilityRole="button"
                    accessibilityLabel="Rest timer"
                  >
                    <UiText textRole="rowTitle" className="shrink">
                      {restEnabled ? `${seconds} ${seconds === 1 ? 'second' : 'seconds'}` : 'Off'}
                    </UiText>
                    <ChevronRight size={18} color={colors.muted} />
                  </Pressable>
                </Link>
              </View>
            </View>
          </View>
          {localProfile && (
            <View className="gap-field">
              <UiText textRole="sectionHeading" accessibilityRole="header">
                On this device
              </UiText>
              <View className="overflow-hidden rounded-card bg-surface px-2 py-2">
                <Link href="/settings/backup" asChild>
                  <SettingsRow
                    title="Backup and restore"
                    accessibilityLabel="Backup and restore"
                    description="Save a private copy before switching phones."
                    icon={<Database size={22} color={colors.accent} />}
                    trailing={<ChevronRight size={20} color={colors.muted} />}
                  />
                </Link>
                <View className="mx-2 my-2 h-px bg-divider" />
                <Link href="/settings/theme" asChild>
                  <SettingsRow
                    title="Appearance"
                    icon={<Palette size={22} color={colors.accent} />}
                    trailing={<ChevronRight size={20} color={colors.muted} />}
                  />
                </Link>
              </View>
              <Link href="/settings/data" asChild>
                <Button
                  variant="ghost"
                  className="flex-row gap-2"
                  accessibilityLabel="Erase device data"
                >
                  <Trash2 size={18} color={colors.destructive} />
                  <UiText textRole="bodyDestructive">Erase device data</UiText>
                </Button>
              </Link>
            </View>
          )}

          <SettingsGroup title="Preferences">
            {localProfile && (
              <Link href="/settings/training-location" asChild>
                <SettingsRow
                  title="Location and equipment"
                  icon={<Library size={22} color={colors.accent} />}
                  trailing={<ChevronRight size={20} color={colors.muted} />}
                />
              </Link>
            )}
            <Link href="/settings/body" asChild>
              <SettingsRow
                title="Body measurements"
                icon={<Ruler size={22} color={colors.accent} />}
                trailing={<ChevronRight size={20} color={colors.muted} />}
              />
            </Link>
            <Link href="/settings/workout-logging" asChild>
              <SettingsRow
                title="Workout logging"
                icon={<Dumbbell size={22} color={colors.accent} />}
                trailing={<ChevronRight size={20} color={colors.muted} />}
              />
            </Link>
            {!localProfile && (
              <Link href="/settings/theme" asChild>
                <SettingsRow
                  title="Appearance"
                  icon={<Palette size={22} color={colors.accent} />}
                  trailing={<ChevronRight size={20} color={colors.muted} />}
                />
              </Link>
            )}
            {!localProfile && (
              <Link href="/settings/time-zone" asChild>
                <SettingsRow
                  title="Time zone"
                  icon={<Globe2 size={22} color={colors.accent} />}
                  trailing={<ChevronRight size={20} color={colors.muted} />}
                />
              </Link>
            )}
            <Link href="/settings/permissions" asChild>
              <SettingsRow
                title="Permissions"
                icon={<Bell size={22} color={colors.accent} />}
                trailing={<ChevronRight size={20} color={colors.muted} />}
              />
            </Link>
          </SettingsGroup>

          <SettingsGroup title="About">
            <Link href="/settings/about" asChild>
              <SettingsRow
                title="About Active"
                icon={<Library size={22} color={colors.accent} />}
                trailing={<ChevronRight size={20} color={colors.muted} />}
              />
            </Link>
          </SettingsGroup>

          <SettingsGroup title="Legal">
            <Link href="/legal/privacy-policy" asChild>
              <SettingsRow
                title="Privacy policy"
                icon={<ShieldCheck size={22} color={colors.accent} />}
                trailing={<ChevronRight size={20} color={colors.muted} />}
              />
            </Link>
            <Link href="/legal/terms-of-service" asChild>
              <SettingsRow
                title="Terms of service"
                icon={<ScrollText size={22} color={colors.accent} />}
                trailing={<ChevronRight size={20} color={colors.muted} />}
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
