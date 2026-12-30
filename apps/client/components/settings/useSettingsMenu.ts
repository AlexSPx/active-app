import { Alert } from 'react-native'
import type { Href } from 'expo-router'
import type { SFSymbol } from 'sf-symbols-typescript'
import * as Application from 'expo-application'
import Constants from 'expo-constants'
import { useAuth } from '../../contexts/AuthContext'
import { launchFacade } from '../../features/launch/launchFacade'
import { useSettingsStore } from '../../features/settings/stores/settingsStore'
import { materialVariants } from '../../features/settings/appearance/palettes'

type Item = {
  title: string
  href: Href
  icon:
    | 'UserRound'
    | 'Ruler'
    | 'Clock3'
    | 'Dumbbell'
    | 'Palette'
    | 'Globe2'
    | 'Bell'
    | 'Database'
    | 'Library'
    | 'ShieldCheck'
    | 'ScrollText'
  symbol: SFSymbol
  value?: string
}

export function useSettingsMenu() {
  const localProfile = launchFacade.auth.getStartupPlan().kind === 'local-profile'
  const { logout, user } = useAuth()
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

  const preferences: Item[] = [
    {
      title: 'Appearance',
      href: '/settings/theme',
      icon: 'Palette',
      symbol: 'paintpalette',
      value: appearance,
    },
  ]
  if (!localProfile)
    preferences.push({
      title: 'Time zone',
      href: '/settings/time-zone',
      icon: 'Globe2',
      symbol: 'globe',
      value: zone.split('/').pop()?.replaceAll('_', ' '),
    })
  preferences.push({
    title: 'Permissions',
    href: '/settings/permissions',
    icon: 'Bell',
    symbol: 'bell',
  })

  const groups: { title: string; items: Item[] }[] = [
    {
      title: 'Training',
      items: [
        {
          title: 'Coach memory',
          href: '/settings/coach-memory',
          icon: 'UserRound',
          symbol: 'person.crop.circle',
        },
        { title: 'Body measurements', href: '/settings/body', icon: 'Ruler', symbol: 'ruler' },
        {
          title: 'Rest timer',
          href: '/settings/rest-timer',
          icon: 'Clock3',
          symbol: 'timer',
          value: timer,
        },
        {
          title: 'Workout logging',
          href: '/settings/workout-logging',
          icon: 'Dumbbell',
          symbol: 'dumbbell',
        },
      ],
    },
    { title: 'Preferences', items: preferences },
    {
      title: 'Data',
      items: localProfile
        ? [
            {
              title: 'Backup and restore',
              href: '/settings/backup',
              icon: 'Database',
              symbol: 'arrow.clockwise.icloud',
            },
            {
              title: 'Data on this device',
              href: '/settings/data',
              icon: 'Database',
              symbol: 'internaldrive',
            },
          ]
        : [],
    },
    {
      title: 'About',
      items: [
        { title: 'About Active', href: '/settings/about', icon: 'Library', symbol: 'info.circle' },
      ],
    },
    {
      title: 'Legal',
      items: [
        {
          title: 'Privacy policy',
          href: '/legal/privacy-policy',
          icon: 'ShieldCheck',
          symbol: 'hand.raised',
        },
        {
          title: 'Terms of service',
          href: '/legal/terms-of-service',
          icon: 'ScrollText',
          symbol: 'doc.text',
        },
      ],
    },
  ]
  return {
    account,
    profileRoute: launchFacade.settings.profileRoute(),
    groups: groups.filter((group) => group.items.length),
    confirmSignOut,
    version,
  }
}
