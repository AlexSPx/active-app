import AsyncStorage from '@react-native-async-storage/async-storage'
import type { SQLiteDatabase } from 'expo-sqlite'
import {
  flushSettingsPersistence,
  useSettingsStore,
} from '../features/settings/stores/settingsStore'
import { useWidgetStore } from '../stores/widgetStore'
import { finishRestore } from './backup'
import { flushProfileStoragePersistence } from './profileStorage'
import { isCurrentProfile, LOCAL_PROFILE_OWNER, type ProfileScope } from './profileScope'

export async function recoverPreferences(db: SQLiteDatabase, scope: ProfileScope) {
  if (scope.ownerId !== LOCAL_PROFILE_OWNER) return
  await finishRestore(db, async ({ settings, widgets }) => {
    await Promise.all([flushSettingsPersistence(), flushProfileStoragePersistence()])
    if (!isCurrentProfile(scope)) throw Error('Profile changed')
    const suffix = encodeURIComponent(scope.ownerId)
    await AsyncStorage.multiSet([
      ['settings-storage:' + suffix, JSON.stringify({ state: settings, version: 0 })],
      ['widget-storage:' + suffix, JSON.stringify({ state: { widgets }, version: 0 })],
    ])
    if (!isCurrentProfile(scope)) throw Error('Profile changed')
    useSettingsStore.setState({ recentExercises: [], favoriteExercises: [], ...settings })
    useWidgetStore.setState({ widgets })
  })
}
