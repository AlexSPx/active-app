import { useRef, useState } from 'react'
import { Alert, View } from 'react-native'
import { Directory, File } from 'expo-file-system'
import { useQueryClient } from '@tanstack/react-query'
import { SettingsPage } from '../../components/settings/SettingsPage'
import { Button, UiText } from '../../components/ui/Controls'
import { launchFacade } from '../../features/launch/launchFacade'
import { useSettingsStore } from '../../features/settings/stores/settingsStore'
import { useRunningWorkoutStore } from '../../features/workout-session/stores/runningWorkoutStore'
import {
  capture,
  decodeBackup,
  encodeBackup,
  maxBackupBytes,
  replace,
  type Snapshot,
} from '../../lib/backup'
import { recoverPreferences } from '../../lib/backupPreferences'
import { useProfileDatabase } from '../../lib/db/ProfileSQLiteProvider'
import { getProfileScope, isCurrentProfile, LOCAL_PROFILE_OWNER } from '../../lib/profileScope'
import { clearWorkoutExerciseCache } from '../../lib/repositories/ExerciseRepository'
import { UserRepository } from '../../lib/repositories/UserRepository'
import { useAuthStore } from '../../stores/authStore'
import { useWidgetStore } from '../../stores/widgetStore'

export default function Backup() {
  const db = useProfileDatabase()
  const queries = useQueryClient()
  const [busy, setBusy] = useState(false)
  const lock = useRef(false)
  const [scope] = useState(getProfileScope)
  const local =
    launchFacade.auth.getStartupPlan().kind === 'local-profile' &&
    scope.ownerId === LOCAL_PROFILE_OWNER
  function guard() {
    if (
      !local ||
      !isCurrentProfile(scope) ||
      useAuthStore.getState().profileOwnerId !== scope.ownerId
    )
      throw Error('Profile changed')
  }
  function snapshot() {
    guard()
    const settings = useSettingsStore.persist.getOptions().partialize!(useSettingsStore.getState())
    return capture(db, { settings, widgets: useWidgetStore.getState().widgets })
  }
  async function run(action: () => Promise<void>) {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    try {
      guard()
      await action()
    } catch (error) {
      if (!/cancel/i.test(String(error)))
        Alert.alert(
          'Backup operation failed',
          'Check your storage and file permissions. Choose an intact Active Next version 1 device backup up to 16 MB.'
        )
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  async function save() {
    const content = await encodeBackup(await snapshot())
    const folder = await Directory.pickDirectoryAsync()
    guard()
    const file = folder.createFile('active-next-' + Date.now() + '.json', 'application/json')
    file.write(content)
    if ((await file.text()) !== content) throw Error('Incomplete file')
    Alert.alert('Backup saved', file.name)
  }
  async function restore(data: Snapshot) {
    function check() {
      guard()
      if (useRunningWorkoutStore.getState().runningWorkout) throw Error('Workout in progress')
    }
    check()
    const filter = { queryKey: ['profile', scope.ownerId] }
    await queries.cancelQueries(filter)
    await replace(db, data, check)
    try {
      await recoverPreferences(db, scope)
      guard()
      const user = await new UserRepository().getCurrentUser()
      guard()
      useAuthStore.setState({ user })
      clearWorkoutExerciseCache()
      await queries.invalidateQueries(filter)
      Alert.alert('Backup restored')
    } catch {
      Alert.alert(
        'Restart Active Next',
        'Training data was restored. Reopen the app to finish applying your profile and preferences.'
      )
    }
  }
  async function open() {
    if (useRunningWorkoutStore.getState().runningWorkout) {
      Alert.alert('Finish your workout before restoring')
      return
    }
    const picked = await File.pickFileAsync({})
    if (picked.canceled) return
    if (!picked.result.size || picked.result.size > maxBackupBytes) throw Error('Invalid size')
    const data = await decodeBackup(await picked.result.text())
    const current = await snapshot()
    guard()
    const lines = (['workouts', 'routines', 'workout_records'] as const).map((name) => {
      const ids = new Set(current[name].filter((r) => !r.is_deleted).map((r) => r.id))
      const incoming = data[name].filter((r) => !r.is_deleted)
      return `${name.replace('_', ' ')} — ${incoming.length} incoming, ${ids.size} current, ${incoming.filter((r) => ids.has(r.id)).length} matching IDs`
    })
    Alert.alert(
      'Replace this device profile?',
      [
        [data.user.firstName, data.user.lastName].filter(Boolean).join(' ') ||
          data.user.username ||
          'Device profile',
        new Date(data.createdAt).toLocaleString(),
        ...lines,
        `Widgets — ${data.preferences.widgets.length} incoming, ${current.preferences.widgets.length} current`,
        'This replaces all workouts, history, routines, profile details, settings and widgets. Current items missing from the backup will be lost. Export first to keep them.',
      ].join('\n'),
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Replace', style: 'destructive', onPress: () => void run(() => restore(data)) },
      ]
    )
  }
  return (
    <SettingsPage title="Backup and restore">
      {local ? (
        <View className="gap-field">
          <UiText textRole="bodyEmphasis">Keep the file private</UiText>
          <UiText textRole="bodyMuted">
            This unencrypted file contains sensitive health and training data. Choose a secure local
            folder.
          </UiText>
          <UiText textRole="bodyMuted">
            Includes your profile, measurements, units, preferences, widgets, routines, workouts,
            embedded exercises, records, sets and notes.
          </UiText>
          <UiText textRole="bodyMuted">
            Excludes unfinished workouts, Coach conversations and draft saves, the built-in exercise
            library, credentials, device IDs, sync data, models and caches.
          </UiText>
          <Button disabled={busy} onPress={() => void run(save)}>
            Export backup
          </Button>
          <Button disabled={busy} variant="surface" onPress={() => void run(open)}>
            Import backup
          </Button>
        </View>
      ) : (
        <UiText textRole="bodyMuted">Available for device profiles only.</UiText>
      )}
    </SettingsPage>
  )
}
