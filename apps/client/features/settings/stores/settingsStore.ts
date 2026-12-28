import { emptyCoachMemory, type CoachMemory } from '../../../../../coach/src/memory'
import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import AsyncStorage from '@react-native-async-storage/async-storage'
import {
  defaultColorScheme,
  parseColorSchemePreference,
  type ColorSchemePreference,
} from '../appearance/palettes'
import { isCurrentProfile, type ProfileScope } from '../../../lib/profileScope'

import { emptyTrainingPreferences, type TrainingPreferences } from '../trainingPreferences'

interface SettingsState {
  recentExercises: string[]
  favoriteExercises: string[]
  rememberExercises: (ids: string[]) => void
  toggleFavorite: (id: string) => void

  trainingPreferences: TrainingPreferences
  coachMemory: CoachMemory
  // Rest timer settings
  restTimerEnabled: boolean
  restTimerDefaultSeconds: number
  showRir: boolean

  // Time zone
  timeZone: string

  // Theme
  theme: 'light' | 'dark' | 'system'
  colorScheme: ColorSchemePreference

  // Body measurements
  bodyWeight: number | null // stored in kg
  height: number | null // stored in cm
  bodyWeightUnit: 'kg' | 'lb'
  heightUnit: 'cm' | 'in'

  // Actions
  setShowRir: (enabled: boolean) => void
  setRestTimerEnabled: (enabled: boolean) => void
  setRestTimerDefaultSeconds: (seconds: number) => void
  setTimeZone: (tz: string) => void
  setTheme: (theme: SettingsState['theme']) => void
  setColorScheme: (colorScheme: SettingsState['colorScheme']) => void
  setBodyWeight: (weight: number | null) => void
  setHeight: (height: number | null) => void
  setBodyWeightUnit: (unit: 'kg' | 'lb') => void
  setHeightUnit: (unit: 'cm' | 'in') => void
  reset: () => void
}

export type SettingsProfileChanges = Partial<
  Pick<
    SettingsState,
    | 'timeZone'
    | 'bodyWeight'
    | 'height'
    | 'bodyWeightUnit'
    | 'heightUnit'
    | 'trainingPreferences'
    | 'coachMemory'
    | 'restTimerEnabled'
    | 'restTimerDefaultSeconds'
    | 'showRir'
  >
>

const pausedStorage = createJSONStorage(() => ({
  getItem: async () => null,
  setItem: async () => {},
  removeItem: async () => {},
}))

let persistenceOperations: Promise<unknown> = Promise.resolve()
let persistencePaused = false

function enqueuePersistence<T>(operation: () => Promise<T>): Promise<T> {
  const next = persistenceOperations.then(operation, operation)
  persistenceOperations = next.catch(() => {})
  return next
}

export async function flushSettingsPersistence(): Promise<void> {
  await persistenceOperations
}

export async function pauseSettingsProfilePersistence(): Promise<void> {
  persistencePaused = true
  await persistenceOperations
}

export function resumeSettingsProfilePersistence(): void {
  persistencePaused = false
}

export const settingsProfileStorage = createJSONStorage(() => ({
  getItem: (name) => AsyncStorage.getItem(name),
  setItem: (name, serializedValue) => {
    if (persistencePaused) return Promise.resolve()
    return enqueuePersistence(async () => {
      if (persistencePaused) return
      const options = useSettingsStore.persist.getOptions()
      if (options.name !== name) {
        await AsyncStorage.setItem(name, serializedValue)
        return
      }

      const currentState = useSettingsStore.getState()
      const state = options.partialize ? options.partialize(currentState) : currentState
      await AsyncStorage.setItem(name, JSON.stringify({ state, version: options.version }))
    })
  },
  removeItem: (name) => {
    if (persistencePaused) return Promise.resolve()
    return enqueuePersistence(() =>
      persistencePaused ? Promise.resolve() : AsyncStorage.removeItem(name)
    )
  },
}))

const defaultSettings = () => ({
  recentExercises: [] as string[],
  favoriteExercises: [] as string[],
  trainingPreferences: emptyTrainingPreferences(),
  coachMemory: emptyCoachMemory(),
  restTimerEnabled: true,
  restTimerDefaultSeconds: 90,
  showRir: false,
  timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
  theme: 'system' as const,
  colorScheme: defaultColorScheme,
  bodyWeight: null,
  height: null,
  bodyWeightUnit: 'kg' as const,
  heightUnit: 'cm' as const,
})

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      ...defaultSettings(),

      rememberExercises: (ids) =>
        set((state) => ({
          recentExercises: [...new Set([...ids, ...state.recentExercises])].slice(0, 20),
        })),
      toggleFavorite: (id) =>
        set(({ favoriteExercises }) => ({
          favoriteExercises: favoriteExercises.includes(id)
            ? favoriteExercises.filter((item) => item !== id)
            : [...favoriteExercises, id],
        })),
      setShowRir: (showRir) => set({ showRir }),
      setRestTimerEnabled: (enabled) => set({ restTimerEnabled: enabled }),
      setRestTimerDefaultSeconds: (seconds) =>
        set({ restTimerDefaultSeconds: Math.max(0, Math.floor(seconds || 0)) }),
      setTimeZone: (tz) => set({ timeZone: tz || 'UTC' }),
      setTheme: (theme) => set({ theme }),
      setColorScheme: (colorScheme) => set({ colorScheme }),
      setBodyWeight: (weight) =>
        set({ bodyWeight: weight == null || isNaN(weight as any) ? null : Math.max(0, weight) }),
      setHeight: (height) =>
        set({ height: height == null || isNaN(height as any) ? null : Math.max(0, height) }),
      setBodyWeightUnit: (unit) => set({ bodyWeightUnit: unit }),
      setHeightUnit: (unit) => set({ heightUnit: unit }),
      reset: () => set(defaultSettings()),
    }),
    {
      name: 'settings-storage',
      storage: settingsProfileStorage,
      skipHydration: true,
      merge: (persistedState, currentState) => {
        const saved = persistedState as Partial<SettingsState> | undefined
        return {
          ...currentState,
          ...defaultSettings(),
          ...saved,
          colorScheme: parseColorSchemePreference(saved?.colorScheme),
        }
      },
      partialize: (state) => ({
        recentExercises: state.recentExercises,
        favoriteExercises: state.favoriteExercises,
        trainingPreferences: state.trainingPreferences,
        coachMemory: state.coachMemory,
        showRir: state.showRir,
        restTimerEnabled: state.restTimerEnabled,
        restTimerDefaultSeconds: state.restTimerDefaultSeconds,
        timeZone: state.timeZone,
        theme: state.theme,
        colorScheme: state.colorScheme,
        bodyWeight: state.bodyWeight,
        height: state.height,
        bodyWeightUnit: state.bodyWeightUnit,
        heightUnit: state.heightUnit,
      }),
    }
  )
)

export async function saveSettingsProfile(
  scope: ProfileScope,
  changes: SettingsProfileChanges
): Promise<void> {
  if (persistencePaused) throw new Error('Settings are being cleared from this device.')
  return enqueuePersistence(async () => {
    if (persistencePaused) throw new Error('Settings are being cleared from this device.')
    const expectedName = `settings-storage:${encodeURIComponent(scope.ownerId)}`
    const options = useSettingsStore.persist.getOptions()
    if (options.name !== expectedName || !options.storage) {
      throw new Error('Settings are not ready for the current profile.')
    }
    if (!isCurrentProfile(scope)) throw new Error('Profile changed while saving settings.')

    const nextState = { ...useSettingsStore.getState(), ...changes }
    const state = options.partialize ? options.partialize(nextState) : nextState

    await AsyncStorage.setItem(expectedName, JSON.stringify({ state, version: options.version }))
    if (!isCurrentProfile(scope)) throw new Error('Profile changed while saving settings.')

    const currentOptions = useSettingsStore.persist.getOptions()
    if (currentOptions.name !== expectedName || currentOptions.storage !== options.storage) {
      throw new Error('Profile changed while saving settings.')
    }

    useSettingsStore.persist.setOptions({ storage: pausedStorage })
    try {
      useSettingsStore.setState(changes)
    } finally {
      useSettingsStore.persist.setOptions({ storage: options.storage })
    }
  })
}
