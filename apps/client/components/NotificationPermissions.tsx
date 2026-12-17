import { useCallback, useState } from 'react'
import * as Notifications from 'expo-notifications'
import { AppState, NativeModules, Platform, View } from 'react-native'
import * as Linking from 'expo-linking'
import * as Application from 'expo-application'
import { useFocusEffect } from 'expo-router'
import { Button, UiText } from './ui/Controls'
import { useCadenceColors } from './ui/useCadenceColors'
import { Bell, Clock3, Check, ChevronRight } from './ui/icons'

interface NotificationPermissionsProps {
  onStatusChange?: (status: { notifications: boolean; alarms: boolean }) => void
  summaryOnly?: boolean
  onboarding?: boolean
}

export default function NotificationPermissions({
  onStatusChange,
  summaryOnly = false,
  onboarding = false,
}: NotificationPermissionsProps) {
  const [notifications, setNotifications] = useState<boolean | null>(null)
  const [alarms, setAlarms] = useState<boolean | null>(null)
  const [alarmUnavailable, setAlarmUnavailable] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const colors = useCadenceColors()
  const checkPermissions = useCallback(async () => {
    try {
      const settings = await Notifications.getPermissionsAsync()
      const allowed =
        settings.granted ||
        settings.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL
      setNotifications(allowed)
      let alarmAllowed: boolean | null = true
      if (Platform.OS === 'android') {
        const module = NativeModules.ExactAlarm ?? NativeModules.ExactAlarmPermission
        if (typeof module?.canScheduleExactAlarms === 'function')
          alarmAllowed = await module.canScheduleExactAlarms()
        else if (typeof module?.hasExactAlarmPermission === 'function')
          alarmAllowed = await module.hasExactAlarmPermission()
        else alarmAllowed = null
      }
      setAlarms(alarmAllowed)
      setAlarmUnavailable(alarmAllowed === null)
      setError(null)
      onStatusChange?.({ notifications: allowed, alarms: alarmAllowed === true })
    } catch {
      setError('Unable to check permissions. Review access in device settings.')
    }
  }, [onStatusChange, summaryOnly])

  useFocusEffect(
    useCallback(() => {
      void checkPermissions()
      const subscription = AppState.addEventListener('change', (state) => {
        if (state === 'active') void checkPermissions()
      })
      return () => subscription.remove()
    }, [checkPermissions])
  )

  const openNotifications = async () => {
    try {
      const current = await Notifications.getPermissionsAsync()
      if (!current.granted && current.canAskAgain) {
        await Notifications.requestPermissionsAsync({
          ios: { allowAlert: true, allowBadge: true, allowSound: true },
        })
        await checkPermissions()
      } else await Linking.openSettings()
    } catch {
      setError('Unable to open notification settings. Try again.')
    }
  }
  const openAlarms = async () => {
    try {
      await Linking.sendIntent('android.settings.REQUEST_SCHEDULE_EXACT_ALARM', [
        { key: 'data', value: `package:${Application.applicationId ?? ''}` },
      ])
    } catch {
      setError('Unable to open alarm settings. Try again.')
    }
  }
  if (summaryOnly)
    return (
      <UiText textRole="caption">
        {error
          ? 'Review device access'
          : notifications === null || (Platform.OS === 'android' && alarms === null)
            ? alarmUnavailable
              ? 'Alarm access unavailable · Review access'
              : 'Checking device access…'
            : notifications && alarms
              ? Platform.OS === 'android'
                ? 'Notifications and alarms allowed'
                : 'Notifications allowed'
              : 'Permission needed · Review access'}
      </UiText>
    )

  const permissions = [
    {
      title: 'Notifications',
      allowed: notifications,
      description: onboarding
        ? 'Get a notification when rest ends or it’s time to train.'
        : 'Allow local rest timer alerts and reminders.',
      onPress: openNotifications,
      icon: Bell,
      visible: true,
    },
    {
      title: 'Alarms & reminders',
      allowed: alarms,
      description: onboarding
        ? 'Let Android deliver timer alerts on time while Active is in the background.'
        : 'Allow precise timer alerts, including when Active is in the background.',
      onPress: openAlarms,
      icon: Clock3,
      visible: Platform.OS === 'android',
    },
  ].filter((permission) => permission.visible)

  if (onboarding)
    return (
      <View className="gap-field">
        {permissions.map((permission) => {
          const Icon = permission.icon
          const unavailable = permission.title === 'Alarms & reminders' && alarmUnavailable
          const checking = permission.allowed === null && !unavailable && !error
          const action = checking
            ? 'Checking…'
            : permission.allowed
              ? 'Allowed · Manage'
              : permission.allowed === false
                ? 'Allow'
                : 'Review in Settings'
          return (
            <Button
              key={permission.title}
              variant="surface"
              shape="card"
              density="card"
              disabled={checking}
              accessibilityLabel={`${permission.title}, ${action}`}
              accessibilityHint={permission.description}
              onPress={
                unavailable
                  ? () =>
                      Linking.openSettings().catch(() =>
                        setError('Unable to open device settings.')
                      )
                  : permission.onPress
              }
            >
              <View className="w-full flex-row items-start gap-field">
                <View
                  className={`h-touch w-touch items-center justify-center rounded-full ${permission.allowed ? 'bg-featured' : 'bg-secondary-container'}`}
                >
                  <Icon
                    size={22}
                    color={permission.allowed ? colors.featuredMuted : colors.onSecondaryContainer}
                    aria-hidden
                  />
                </View>
                <View className="flex-1 gap-compact">
                  <UiText textRole="bodyEmphasis">{permission.title}</UiText>
                  <UiText textRole="caption">{permission.description}</UiText>
                  <View className="mt-2 flex-row items-center gap-1">
                    {permission.allowed && <Check size={18} color={colors.accent} aria-hidden />}
                    <UiText textRole="captionEmphasis" className="text-accent">
                      {action}
                    </UiText>
                    {!checking && <ChevronRight size={16} color={colors.accent} aria-hidden />}
                  </View>
                </View>
              </View>
            </Button>
          )
        })}
        {!!error && (
          <UiText
            textRole="captionDestructive"
            className="mx-field mb-field"
            accessibilityLiveRegion="polite"
          >
            {error}
          </UiText>
        )}
      </View>
    )

  return (
    <View className="gap-section">
      {permissions.map((permission) => (
        <View key={permission.title} className="gap-field">
          <View className="flex-row items-center justify-between gap-field">
            <UiText textRole="bodyEmphasis" className="flex-1">
              {permission.title}
            </UiText>
            <View className="rounded-control bg-raised px-compact py-compact">
              <UiText textRole={permission.allowed === false ? 'captionDestructive' : 'caption'}>
                {permission.allowed === null
                  ? permission.title === 'Alarms & reminders' && alarmUnavailable
                    ? 'Unavailable'
                    : 'Checking…'
                  : permission.allowed
                    ? 'Allowed'
                    : 'Not allowed'}
              </UiText>
            </View>
          </View>
          <UiText textRole="caption">{permission.description}</UiText>
          {permission.title === 'Alarms & reminders' && (
            <UiText textRole="caption">Android only</UiText>
          )}
          <Button variant="ghost" className="self-start" onPress={permission.onPress}>
            <UiText textRole="captionEmphasis">
              {permission.allowed
                ? 'Manage in device settings ↗'
                : permission.allowed === false
                  ? 'Allow access ↗'
                  : 'Review device settings ↗'}
            </UiText>
          </Button>
        </View>
      ))}
      {!!error && (
        <UiText textRole="captionDestructive" accessibilityLiveRegion="polite">
          {error}
        </UiText>
      )}
      {notifications === false && (
        <UiText textRole="caption">
          Rest timer alerts won’t arrive until notifications are allowed.
        </UiText>
      )}
    </View>
  )
}
