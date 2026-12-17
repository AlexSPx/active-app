import { useRef, useState } from 'react'
import { Alert, View } from 'react-native'
import { Directory, File } from 'expo-file-system'
import { useQueryClient } from '@tanstack/react-query'
import { ArrowDown, ChevronRight, ScrollText } from '../../components/ui/icons'
import { useCadenceColors } from '../../components/ui/useCadenceColors'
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
  restoreImpact,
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
  const colors = useCadenceColors()
  const queries = useQueryClient()
  const [busy, setBusy] = useState(false)
  const [preview, setPreview] = useState<{ current: Snapshot; data: Snapshot } | null>(null)
  const [copy, setCopy] = useState<string | null>(null)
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
      const reason = error instanceof Error ? error.message : ''
      if (/cancel/i.test(reason)) return
      if (reason === 'Workout in progress') Alert.alert('Finish your workout before restoring')
      else if (reason === 'Profile changed')
        Alert.alert('Profile changed', 'Reopen Backup and restore for your current profile.')
      else if (reason === 'Data changed')
        Alert.alert('Your data changed', 'Select the backup again to review the latest changes.')
      else if (reason === 'Invalid backup')
        Alert.alert(
          'Invalid backup',
          'Choose an intact Active Next version 1 backup. No training data was replaced.'
        )
      else if (reason === 'Invalid size' || reason === 'Backup too large')
        Alert.alert('Unsupported file size', 'Choose a non-empty backup up to 16 MB.')
      else
        Alert.alert(
          'Could not complete the backup operation',
          'Check available storage and file permissions, then try again.'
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
    guard()
    if (preview) setCopy(file.name)
    Alert.alert('Backup saved', file.name)
  }
  async function restore(data: Snapshot) {
    function check() {
      guard()
      if (useRunningWorkoutStore.getState().runningWorkout) throw Error('Workout in progress')
    }
    check()
    const current = await snapshot()
    check()
    if (
      !preview ||
      JSON.stringify({ ...current, createdAt: null }) !==
        JSON.stringify({ ...preview.current, createdAt: null })
    ) {
      setPreview(null)
      throw Error('Data changed')
    }
    const filter = { queryKey: ['profile', scope.ownerId] }
    await queries.cancelQueries(filter)
    await replace(db, data, check)
    setPreview(null)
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
    const content = await picked.result.text()
    let data: Snapshot
    try {
      data = await decodeBackup(content)
    } catch {
      throw Error('Invalid backup')
    }
    const current = await snapshot()
    guard()
    setCopy(null)
    setPreview({ current, data })
  }
  return (
    <SettingsPage title="Backup and restore">
      {local && preview ? (
        <View className="gap-field">
          <UiText textRole="cardTitle" accessibilityRole="header">
            Review replacement
          </UiText>
          <UiText textRole="bodyMuted">
            {[preview.data.user.firstName, preview.data.user.lastName].filter(Boolean).join(' ') ||
              preview.data.user.username ||
              'Device profile'}{' '}
            · {new Date(preview.data.createdAt).toLocaleString()}
          </UiText>
          <UiText textRole="bodyMuted">
            Restore replaces this profile, its settings and training data. It does not merge them.
            Even matching items return to the version in the file.
          </UiText>
          {restoreImpact(preview.current, preview.data).map((item) => (
            <View key={item.name} className="gap-compact rounded-card bg-surface p-field">
              <UiText textRole="bodyEmphasis">
                {
                  { workouts: 'Workouts', routines: 'Routines', workout_records: 'History' }[
                    item.name
                  ]
                }{' '}
                · {item.current} now → {item.incoming} in file
              </UiText>
              <UiText textRole={item.missing ? 'captionDestructive' : 'caption'}>
                {item.missing} removed
                {item.missing
                  ? ': ' + item.examples.join(', ') + (item.missing > 3 ? '…' : '')
                  : ''}
              </UiText>
            </View>
          ))}
          <UiText textRole="caption">
            Widgets · {preview.current.preferences.widgets.length} now →{' '}
            {preview.data.preferences.widgets.length} in file
          </UiText>
          <UiText textRole="caption">
            Save an unencrypted safety copy to a private folder first.
          </UiText>
          {copy && (
            <UiText textRole="captionEmphasis" accessibilityLiveRegion="polite">
              Saved · {copy}
            </UiText>
          )}
          <Button disabled={busy} onPress={() => void run(save)}>
            Save safety copy
          </Button>
          <Button
            disabled={busy}
            variant="surface"
            onPress={() =>
              Alert.alert(
                'Replace this device profile?',
                'The current data will be overwritten. This cannot be undone without a backup.',
                [
                  { text: 'Cancel', style: 'cancel' },
                  {
                    text: 'Replace',
                    style: 'destructive',
                    onPress: () => void run(() => restore(preview.data)),
                  },
                ]
              )
            }
          >
            <UiText textRole="bodyDestructive">Replace device profile…</UiText>
          </Button>
          <Button disabled={busy} variant="ghost" onPress={() => setPreview(null)}>
            Cancel
          </Button>
        </View>
      ) : local ? (
        <>
          <View className="gap-compact">
            <UiText textRole="sectionHeading" accessibilityRole="header">
              Keep a safe copy
            </UiText>
            <UiText textRole="bodyMuted">
              Backups contain unencrypted health and training data. Choose a private folder outside
              the app.
            </UiText>
          </View>
          <View className="gap-field rounded-card bg-surface p-card">
            <UiText textRole="rowTitle">Device profile</UiText>
            <UiText textRole="bodyMuted">
              Includes your profile, measurements, units, preferences, widgets, routines, workouts,
              embedded exercises, records, sets and notes.
            </UiText>
            <UiText textRole="rowSummary">
              Excludes unfinished workouts, Coach conversations and draft saves, the built-in
              exercise library, credentials, device IDs, sync data, models and caches.
            </UiText>
            <Button
              className="min-h-action"
              disabled={busy}
              onPress={() => void run(save)}
              accessibilityLabel="Export backup"
            >
              <View className="flex-row items-center gap-field">
                <ArrowDown color={colors.onAccent} size={20} aria-hidden />
                <UiText textRole="buttonOnAccent">Export backup</UiText>
              </View>
            </Button>
          </View>
          <View className="gap-field">
            <UiText textRole="sectionHeading" accessibilityRole="header">
              Restore
            </UiText>
            <UiText textRole="bodyMuted">
              A backup replaces this profile. It does not merge entries.
            </UiText>
            <Button
              variant="surface"
              shape="control"
              disabled={busy}
              onPress={() => void run(open)}
              accessibilityLabel="Import backup, preview replacement"
            >
              <View className="min-h-[72px] w-full flex-row items-center gap-field py-field">
                <View className="h-10 w-10 items-center justify-center rounded-control bg-raised">
                  <ScrollText size={20} color={colors.accent} aria-hidden />
                </View>
                <View className="min-w-0 flex-1 gap-compact">
                  <UiText textRole="rowTitle">Import backup</UiText>
                  <UiText textRole="rowSummary">Preview replacement</UiText>
                </View>
                <ChevronRight size={18} color={colors.muted} aria-hidden />
              </View>
            </Button>
          </View>
        </>
      ) : (
        <UiText textRole="bodyMuted">Available for device profiles only.</UiText>
      )}
    </SettingsPage>
  )
}
