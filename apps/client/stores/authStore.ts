import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import AsyncStorage from '@react-native-async-storage/async-storage'
import * as SQLite from 'expo-sqlite'
import * as FileSystem from 'expo-file-system/legacy'
import { config } from '../config/api'
import { useSettingsStore } from '../features/settings'
import {
  flushSettingsPersistence,
  saveSettingsProfile,
} from '../features/settings/stores/settingsStore'
import { useUiStore } from './uiStore'
import { resetAllStores } from '../utils/storeReset'
import { queryClient } from '../lib/queryClient'
import { syncEngine } from '../lib/sync'
import {
  flushProfileStoragePersistence,
  hydrateProfileStores,
  suspendProfileStoresForDeviceErase,
} from '../lib/profileStorage'
import { waitForSharedDatabaseDetach } from '../lib/db/connection'
import { completePendingDeviceErase, DEVICE_DATA_ERASE_PENDING_KEY } from '../lib/db/eraseJournal'
import { cancelAllScheduledNotifications } from '../services/notificationService'
import {
  getProfileScope,
  isCurrentProfile,
  LOCAL_PROFILE_OWNER,
  LOCAL_USER_ID,
  profileOwnerForUser,
  profileOwnerForConnection,
  setActiveProfileOwner,
  getCurrentProfileVersion,
  mergeCurrentProfileVersion,
  onProfileVersion,
} from '../lib/profileScope'
import { AuthRepository, UserRepository } from 'lib/repositories'

import type { User, LoginRequest, ApiError, RegisterRequest, UpdateUserRequest } from '../types/api'
import { networkPolicy, resetNetworkPreferenceAfterDeviceErase } from './networkStore'
import { launchFacade } from '../features/launch/launchFacade'
import { z } from 'zod'
import {
  clearConnection,
  loadConnection,
  type ConnectionScope,
} from '../features/selfHosted/storage'
import { publishConnection } from '../features/selfHosted/connectionState'

const activeSelfHostedProfileKey = 'selfHosted.profile'
const connectionScopeSchema = z
  .object({ instanceId: z.string().min(1), accountId: z.string().min(1) })
  .strict()

const authRepository = new AuthRepository()
const userRepository = new UserRepository()
let authPersistenceReady = false
let secureCredentialsMigrated = false
let authSessionGeneration = 0
let authTransitions: Promise<void> = Promise.resolve()
let selfHostedProfileWrites: Promise<void> = Promise.resolve()

function serializeAuthTransition<T>(operation: () => Promise<T>): Promise<T> {
  const next = authTransitions.then(operation, operation)
  authTransitions = next.then(
    () => undefined,
    () => undefined
  )
  return next
}

const authStorage = createJSONStorage(() => ({
  getItem: (name) => AsyncStorage.getItem(name),
  setItem: (name, value) => (authPersistenceReady ? AsyncStorage.setItem(name, value) : undefined),
  removeItem: (name) => AsyncStorage.removeItem(name),
}))

function clearAuthState(set: (partial: Partial<AuthState>) => void) {
  set({
    startupError: null,
    isAuthenticated: false,
    user: null,
    token: null,
    refreshToken: null,
    isLoading: false,
    isProfileLoading: false,
    profileError: null,
    serverSession: 'unknown',
    error: null,
    isProfileTransitioning: false,
    logoutRetryRequired: false,
  })
}

async function waitForHydration(store: {
  persist: { hasHydrated: () => boolean; rehydrate: () => Promise<void> | void }
}): Promise<unknown> {
  if (!store.persist.hasHydrated()) {
    try {
      await store.persist.rehydrate()
    } catch (error) {
      return error
    }
  }
  return store.persist.hasHydrated() ? undefined : new Error('Could not restore saved data')
}

async function persistSession(
  exchange: () => Promise<{ token: string; refreshToken: string }>,
  generation: number,
  set: (partial: Partial<AuthState>) => void,
  get: () => AuthState
): Promise<boolean> {
  return serializeAuthTransition(async () => {
    if (generation !== authSessionGeneration) return false
    set({ isProfileTransitioning: true })
    try {
      const pendingRequests = authRepository.invalidatePendingRequests()
      await syncEngine.pauseAndDrain()
      await queryClient.cancelQueries()
      queryClient.clear()
      await resetAllStores()
      if (generation !== authSessionGeneration) return false

      await pendingRequests
      const response = await exchange()
      if (generation !== authSessionGeneration) return false
      await authRepository.invalidatePendingRequests()
      set({
        isAuthenticated: false,
        user: null,
        token: null,
        refreshToken: null,
        serverSession: 'unknown',
      })

      // A successful exchange may have changed credentials before the server
      // profile reveals the new owner. Keep the previous account database out
      // of the active tree until that identity is known.
      if (get().profileOwnerId !== LOCAL_PROFILE_OWNER) {
        setActiveProfileOwner(LOCAL_PROFILE_OWNER)
        set({ profileOwnerId: LOCAL_PROFILE_OWNER })
        await hydrateProfileStores(LOCAL_PROFILE_OWNER, get().legacyOwnerId)
        if (generation !== authSessionGeneration) return false
      }

      if (launchFacade.auth.sessionStorageKind() === 'secure-store') {
        await authRepository.setToken(response.token)
        if (generation !== authSessionGeneration) return false
        await authRepository.setRefreshToken(response.refreshToken)
      }
      if (generation !== authSessionGeneration) return false
      beginAuthenticatedSession(set, response)
      return true
    } catch (error) {
      if (generation === authSessionGeneration) {
        authRepository.resumePendingRequests()
        set({ isProfileTransitioning: false })
      }
      throw error
    }
  })
}

function syncUserToSettings(user: User) {
  if (user.timezone) {
    try {
      useSettingsStore.getState().setTimeZone(user.timezone)
    } catch (e) {
      console.error('Failed to sync timezone to settings store', e)
      useSettingsStore.getState().setTimeZone('UTC')
    }
  }

  if (user.measurements) {
    try {
      const { weightKg, heightCm } = user.measurements
      useSettingsStore.getState().setBodyWeight(typeof weightKg === 'number' ? weightKg : null)
      useSettingsStore.getState().setHeight(typeof heightCm === 'number' ? heightCm : null)
    } catch (e) {
      console.error('Failed to sync measurements to settings store', e)
    }
  }
}

function isStaleProfileSnapshot(user: User): boolean {
  const currentVersion = getCurrentProfileVersion()
  return (
    currentVersion !== null &&
    (user.profileVersion === undefined || user.profileVersion < currentVersion)
  )
}

interface AuthState {
  // State
  isStartupReady: boolean
  startupError: string | null
  profileOwnerId: string
  legacyOwnerId: string | null
  isProfileTransitioning: boolean
  isDeviceDataErasing: boolean
  deviceDataEraseError: string | null
  logoutRetryRequired: boolean
  // Local access remains available when the remote session cannot be checked.
  isAuthenticated: boolean
  serverSession: 'unknown' | 'valid' | 'invalid'
  user: User | null
  token: string | null
  refreshToken: string | null
  isLoading: boolean
  isProfileLoading: boolean
  profileError: string | null
  error: string | null

  // Actions
  login: (credentials: LoginRequest) => Promise<void>
  loginWithGoogle: (idToken: string) => Promise<void>
  loginWithWorkOS: (code: string) => Promise<void>
  register: (payload: RegisterRequest) => Promise<void>
  logout: () => Promise<void>
  eraseDeviceData: () => Promise<void>
  fetchUser: () => Promise<void>
  updateUser: (payload: UpdateUserRequest) => Promise<User | null>
  clearError: () => void

  // Internal actions
  setLoading: (loading: boolean) => void
  setError: (error: string | null) => void
  setUser: (user: User | null) => void
  setToken: (token: string | null) => void
  setRefreshToken: (token: string | null) => void
  markServerSessionInvalid: () => void
  markProfileDatabaseReady: (ownerId: string) => void
}

async function persistScrubbedAuthState(state: AuthState): Promise<void> {
  const user = launchFacade.auth.persistedUser(state.user)
  await AsyncStorage.setItem(
    'auth-storage',
    JSON.stringify({
      state: { user, isAuthenticated: state.isAuthenticated },
      version: 0,
    })
  )
}

async function persistScrubbedAuthStateForGeneration(generation: number): Promise<boolean> {
  return serializeAuthTransition(async () => {
    if (generation !== authSessionGeneration) return false
    await persistScrubbedAuthState(useAuthStore.getState())
    return generation === authSessionGeneration
  })
}

async function switchProfile(
  ownerId: string,
  generation: number,
  set: (partial: Partial<AuthState>) => void,
  get: () => AuthState
): Promise<boolean> {
  return serializeAuthTransition(async () => {
    if (generation !== authSessionGeneration) return false
    if (get().profileOwnerId === ownerId) return true

    set({
      isProfileTransitioning: true,
      isLoading: false,
      profileError: null,
      user: null,
    })
    const pendingRequests = authRepository.invalidatePendingRequests()
    try {
      await syncEngine.pauseAndDrain()
      await queryClient.cancelQueries()
      queryClient.clear()
      await pendingRequests
      setActiveProfileOwner(ownerId)
      await hydrateProfileStores(ownerId, get().legacyOwnerId)
      await resetAllStores()
      if (generation !== authSessionGeneration) return false

      // Provider sees the new owner only after stores have been switched and hydrated.
      set({ profileOwnerId: ownerId })
      return true
    } catch (error) {
      if (generation === authSessionGeneration) {
        authRepository.resumePendingRequests()
        const apiError = error as ApiError
        set({
          isLoading: false,
          isProfileLoading: false,
          isProfileTransitioning: false,
          profileError: apiError.message || 'Could not restore this profile',
        })
      }
      throw error
    }
  })
}

export async function selectSelfHostedProfile(scope: ConnectionScope | null): Promise<void> {
  const generation = ++authSessionGeneration
  const ownerId = scope ? profileOwnerForConnection(scope) : LOCAL_PROFILE_OWNER
  const previous = useAuthStore.getState()
  try {
    await switchProfile(ownerId, generation, useAuthStore.setState, useAuthStore.getState)
    const write = selfHostedProfileWrites.then(async () => {
      if (generation !== authSessionGeneration) return
      if (scope)
        await AsyncStorage.setItem(
          activeSelfHostedProfileKey,
          JSON.stringify(
            connectionScopeSchema.parse({
              instanceId: scope.instanceId,
              accountId: scope.accountId,
            })
          )
        )
      else await AsyncStorage.removeItem(activeSelfHostedProfileKey)
    })
    selfHostedProfileWrites = write.catch(() => {})
    await write
  } catch (error) {
    if (generation === authSessionGeneration) {
      try {
        setActiveProfileOwner(previous.profileOwnerId)
        await hydrateProfileStores(previous.profileOwnerId, previous.legacyOwnerId)
        useAuthStore.setState({
          profileOwnerId: previous.profileOwnerId,
          user: previous.user,
          isAuthenticated: previous.isAuthenticated,
          isProfileTransitioning: false,
        })
      } catch {
        useAuthStore.setState({ startupError: 'We couldn’t restore your local data.' })
      }
    }
    throw error
  }
}

function beginAuthenticatedSession(
  set: (partial: Partial<AuthState>) => void,
  response: { token: string; refreshToken: string }
) {
  authSessionGeneration += 1
  set({
    isAuthenticated: true,
    isProfileTransitioning: true,
    isLoading: false,
    user: null,
    token: launchFacade.auth.sessionStorageKind() === 'browser' ? null : response.token,
    refreshToken:
      launchFacade.auth.sessionStorageKind() === 'browser' ? null : response.refreshToken,
    serverSession: 'unknown',
    isProfileLoading: false,
    profileError: null,
    startupError: null,
  })
}

async function fetchProfileAfterLogin(get: () => AuthState) {
  try {
    await get().fetchUser()
  } catch {
    // The credential exchange succeeded; AuthGuard presents the profile retry state.
  }
}

async function authenticate(
  exchange: () => Promise<{ token: string; refreshToken: string }>,
  fallbackError: string,
  set: (partial: Partial<AuthState>) => void,
  get: () => AuthState
): Promise<boolean> {
  const accountAction = launchFacade.auth.accountActionDecision()
  if (accountAction.kind === 'unavailable') {
    set({ isLoading: false, error: accountAction.message })
    return false
  }

  const generation = authSessionGeneration
  set({ isLoading: true, error: null })
  try {
    if (!(await persistSession(exchange, generation, set, get))) return false
    await fetchProfileAfterLogin(get)
    return true
  } catch (error) {
    if (generation === authSessionGeneration) {
      set({
        isLoading: false,
        isProfileTransitioning: false,
        error: (error as ApiError).message || fallbackError,
      })
    }
    throw error
  }
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      // Initial state
      isStartupReady: false,
      startupError: null,
      profileOwnerId: LOCAL_PROFILE_OWNER,
      legacyOwnerId: null,
      isProfileTransitioning: false,
      isDeviceDataErasing: false,
      deviceDataEraseError: null,
      logoutRetryRequired: false,
      isAuthenticated: false,
      serverSession: 'unknown',
      user: null,
      token: null,
      refreshToken: null,
      isLoading: false,
      isProfileLoading: false,
      profileError: null,
      error: null,

      // Actions
      loginWithWorkOS: async (code: string) => {
        await authenticate(
          () => authRepository.loginWithWorkOS(code),
          'WorkOS login failed',
          set,
          get
        )
      },

      login: async (credentials: LoginRequest) => {
        await authenticate(() => authRepository.login(credentials), 'Login failed', set, get)
      },

      register: async (payload) => {
        await authenticate(() => authRepository.register(payload), 'Registration failed', set, get)
      },

      loginWithGoogle: async (idToken: string) => {
        await authenticate(
          () => authRepository.loginWithGoogle(idToken),
          'Google login failed',
          set,
          get
        )
      },

      logout: async () => {
        const previousState = get()
        const previousPersistenceReady = authPersistenceReady
        const wasLocalProfileReady =
          previousState.profileOwnerId === LOCAL_PROFILE_OWNER &&
          !previousState.isProfileTransitioning
        let credentialCleanupAttempted = false
        let profileSwitchStarted = false
        let profileSwitchCommitted = false
        authSessionGeneration += 1
        const generation = authSessionGeneration
        const pendingRequests = authRepository.invalidatePendingRequests()
        useUiStore.getState().hideFinishedCongrats()
        authPersistenceReady = false
        set({
          isProfileTransitioning: true,
          logoutRetryRequired: false,
          isAuthenticated: false,
          user: null,
          token: null,
          refreshToken: null,
          isLoading: false,
        })
        await serializeAuthTransition(async () => {
          try {
            await syncEngine.pauseAndDrain()
            await pendingRequests
            await queryClient.cancelQueries()
            queryClient.clear()
            try {
              credentialCleanupAttempted = true
              await authRepository.removeToken()
              await authRepository.removeRefreshToken()
            } catch (error) {
              if ((error as { code?: string })?.code !== 'SECURE_STORE_UNAVAILABLE') throw error
              await AsyncStorage.multiRemove([
                config.STORAGE_KEYS.TOKEN,
                config.STORAGE_KEYS.REFRESH_TOKEN,
              ])
            }
            await AsyncStorage.multiRemove([
              config.STORAGE_KEYS.TOKEN,
              config.STORAGE_KEYS.REFRESH_TOKEN,
            ])

            if (!wasLocalProfileReady) {
              profileSwitchStarted = true
              setActiveProfileOwner(LOCAL_PROFILE_OWNER)
              await hydrateProfileStores(LOCAL_PROFILE_OWNER, get().legacyOwnerId)
              if (generation !== authSessionGeneration) return
              set({ profileOwnerId: LOCAL_PROFILE_OWNER })
              profileSwitchCommitted = true
            }
            await resetAllStores()
            clearAuthState(set)
            authRepository.resumePendingRequests()
            await AsyncStorage.removeItem('auth-storage')
            authPersistenceReady = true
          } catch (error) {
            console.error('Logout error:', error)
            if (generation === authSessionGeneration) {
              authRepository.resumePendingRequests()
              if (!credentialCleanupAttempted && !profileSwitchStarted) {
                authPersistenceReady = previousPersistenceReady
                set({
                  isAuthenticated: previousState.isAuthenticated,
                  user: previousState.user,
                  token: previousState.token,
                  refreshToken: previousState.refreshToken,
                  serverSession: previousState.serverSession,
                  isLoading: false,
                  isProfileLoading: false,
                  isProfileTransitioning: previousState.isProfileTransitioning,
                  logoutRetryRequired: previousState.logoutRetryRequired,
                  startupError: previousState.startupError,
                  error: 'Could not sign out. Please try again.',
                })
              } else {
                authPersistenceReady = false
                set({
                  profileOwnerId: profileSwitchStarted
                    ? getProfileScope().ownerId
                    : get().profileOwnerId,
                  isAuthenticated: false,
                  user: null,
                  token: null,
                  refreshToken: null,
                  isLoading: false,
                  isProfileLoading: false,
                  isProfileTransitioning:
                    credentialCleanupAttempted || (profileSwitchStarted && !profileSwitchCommitted),
                  error: 'Could not sign out. Please try again.',
                  logoutRetryRequired: true,
                  ...(profileSwitchStarted
                    ? { startupError: 'We couldn’t restore your local data.' }
                    : {}),
                })
              }
            }
          }
        })
      },

      eraseDeviceData: async () => runDeviceDataErase({ writeMarker: true, resumeStartup: true }),

      fetchUser: async () => {
        if (launchFacade.auth.profileFetchDecision() === 'skip') return

        const generation = authSessionGeneration
        const requestScope = getProfileScope()
        try {
          set({ isProfileLoading: true, profileError: null, serverSession: 'unknown' })

          const user = await userRepository.getCurrentUser()
          if (generation !== authSessionGeneration || !isCurrentProfile(requestScope)) return

          const ownerId = profileOwnerForUser(user.id)
          const previousOwnerId = get().profileOwnerId
          const profileChanged = ownerId !== previousOwnerId
          if (profileChanged) {
            const switched = await switchProfile(ownerId, generation, set, get)
            if (!switched || generation !== authSessionGeneration) return
          }
          if (getProfileScope().ownerId !== ownerId) return

          if (isStaleProfileSnapshot(user)) {
            set({
              isProfileLoading: false,
              profileError: null,
              serverSession: 'valid',
              isProfileTransitioning: profileChanged,
            })
            return
          }

          set({
            user,
            isProfileLoading: false,
            profileError: null,
            serverSession: 'valid',
            isProfileTransitioning: profileChanged,
          })
          if (user.profileVersion !== undefined) {
            mergeCurrentProfileVersion(getProfileScope(), user.profileVersion)
          }

          syncUserToSettings(user)
        } catch (error) {
          if (generation !== authSessionGeneration) throw error
          if (!isCurrentProfile(requestScope)) return
          const apiError = error as ApiError
          const loginTransitionActive = get().isLoading
          set({
            isProfileLoading: false,
            profileError: apiError.message || 'Failed to fetch user data',
            // A stale profile request can reject after a new login has begun.
            // Keep the old owner hidden until that credential exchange settles.
            isProfileTransitioning: loginTransitionActive,
            serverSession:
              apiError.status === 401
                ? 'invalid'
                : apiError.status == null
                  ? get().serverSession
                  : 'unknown',
          })
          if (get().profileOwnerId === LOCAL_PROFILE_OWNER) {
            authRepository.resumePendingRequests()
          }
          throw error
        }
      },

      updateUser: async (payload: UpdateUserRequest) => {
        const generation = authSessionGeneration
        const requestScope = getProfileScope()
        try {
          set({ isLoading: true, error: null })
          const updated = await userRepository.updateCurrentUser({
            ...payload,
            baseVersion:
              payload.baseVersion ??
              getCurrentProfileVersion() ??
              get().user?.profileVersion ??
              undefined,
          })
          if (generation !== authSessionGeneration || !isCurrentProfile(requestScope)) return null
          if (profileOwnerForUser(updated.id) !== get().profileOwnerId) return null
          if (isStaleProfileSnapshot(updated)) {
            set({
              isLoading: false,
              serverSession: launchFacade.auth.profileUpdateSession(get().serverSession),
            })
            return get().user
          }
          const profileUpdate = launchFacade.auth.profileUpdateHandling(updated)
          if (profileUpdate.kind === 'device-profile') {
            await saveSettingsProfile(requestScope, profileUpdate.settings)
            if (generation !== authSessionGeneration || !isCurrentProfile(requestScope)) return null
          }
          // Merge with existing state (server returns full user shape)
          set({
            user: updated,
            isLoading: false,
            serverSession: launchFacade.auth.profileUpdateSession(get().serverSession),
          })
          if (updated.profileVersion !== undefined) {
            mergeCurrentProfileVersion(requestScope, updated.profileVersion)
          }

          if (profileUpdate.kind === 'account-profile') syncUserToSettings(updated)
          return updated
        } catch (error) {
          if (generation !== authSessionGeneration || !isCurrentProfile(requestScope)) return null
          const apiError = error as ApiError
          set({
            isLoading: false,
            error: apiError.message || 'Failed to update user',
          })
          // A rejected remote session does not erase the local profile or data.
          if (apiError.status === 401) {
            set({ serverSession: 'invalid' })
            return null
          }
          throw error
        }
      },

      clearError: () => set({ error: null }),

      // Internal actions
      setLoading: (isLoading: boolean) => set({ isLoading }),
      setError: (error: string | null) => set({ error }),
      setUser: (user: User | null) => {
        if (user && profileOwnerForUser(user.id) !== get().profileOwnerId) return
        if (user && isStaleProfileSnapshot(user)) return
        set({ user })
        if (user?.profileVersion !== undefined) {
          mergeCurrentProfileVersion(getProfileScope(), user.profileVersion)
        }
      },
      setToken: (token: string | null) => set({ token, isAuthenticated: !!token }),
      setRefreshToken: (refreshToken: string | null) => set({ refreshToken }),
      markServerSessionInvalid: () => set({ serverSession: 'invalid' }),
      markProfileDatabaseReady: (ownerId: string) => {
        if (ownerId === get().profileOwnerId) {
          authRepository.resumePendingRequests()
          set({ isProfileTransitioning: false })
        }
      },
    }),
    {
      name: 'auth-storage',
      storage: authStorage,
      // Only persist essential data
      partialize: (state) => ({
        ...(launchFacade.auth.sessionStorageKind() === 'secure-store' && !secureCredentialsMigrated
          ? { token: state.token, refreshToken: state.refreshToken }
          : {}),
        user: launchFacade.auth.persistedUser(state.user),
        isAuthenticated: state.isAuthenticated,
      }),
    }
  )
)

onProfileVersion((scope, version) => {
  const state = useAuthStore.getState()
  if (!state.user || state.profileOwnerId !== scope.ownerId) return
  if (state.user.profileVersion !== undefined && state.user.profileVersion >= version) return
  useAuthStore.setState({ user: { ...state.user, profileVersion: version } })
})

// Restore local state first; server profile validation continues in the background.
let initializationPromise: Promise<void> | null = null

export function initializeAuth(retry = false): Promise<void> {
  if (retry) {
    initializationPromise = null
    authPersistenceReady = false
    useAuthStore.setState({ isStartupReady: false, startupError: null })
  }
  if (!initializationPromise) initializationPromise = initializeAuthState()
  return initializationPromise
}

async function initializeAuthState(): Promise<void> {
  let generation = authSessionGeneration
  const startupPlan = launchFacade.auth.getStartupPlan()
  let shouldRefreshProfile = false
  try {
    if (startupPlan.kind !== 'local-profile') await networkPolicy.ready()
    const hydrationError = await waitForHydration(useAuthStore)
    if (hydrationError) throw hydrationError
    if (generation !== authSessionGeneration) return

    const resumedErase = await completePendingDeviceErase(AsyncStorage, () =>
      runDeviceDataErase({ writeMarker: false, resumeStartup: false, removeMarker: false })
    )
    if (resumedErase) generation = authSessionGeneration
    if (useAuthStore.getState().deviceDataEraseError) return
    if (generation !== authSessionGeneration) return

    // The last persisted auth user is the only identity allowed to claim legacy data.
    const cachedState = useAuthStore.getState()
    const cachedOwnerId = cachedState.user?.id ? profileOwnerForUser(cachedState.user.id) : null
    const legacyOwnerId = cachedOwnerId?.startsWith('selfhosted:') ? null : cachedOwnerId
    if (startupPlan.kind === 'local-profile') publishConnection(null)
    const savedScope =
      startupPlan.kind === 'local-profile'
        ? await AsyncStorage.getItem(activeSelfHostedProfileKey)
        : null
    const scope = savedScope ? connectionScopeSchema.parse(JSON.parse(savedScope)) : null
    const ownerId = scope
      ? profileOwnerForConnection(scope)
      : (legacyOwnerId ?? LOCAL_PROFILE_OWNER)
    if (cachedOwnerId !== ownerId) useAuthStore.setState({ user: null })
    setActiveProfileOwner(ownerId)
    if (cachedOwnerId === ownerId && cachedState.user?.profileVersion !== undefined) {
      mergeCurrentProfileVersion(getProfileScope(), cachedState.user.profileVersion)
    }
    await hydrateProfileStores(ownerId, legacyOwnerId)
    if (generation !== authSessionGeneration) return
    useAuthStore.setState({
      profileOwnerId: ownerId,
      legacyOwnerId,
      isProfileTransitioning: false,
    })

    const hydratedState = useAuthStore.getState()
    try {
      if (startupPlan.kind === 'local-profile') {
        await authRepository.removeToken()
        await authRepository.removeRefreshToken()
        useAuthStore.setState({
          isAuthenticated: !!hydratedState.user,
          token: null,
          refreshToken: null,
          serverSession: 'unknown',
        })
        if (
          !(await persistScrubbedAuthStateForGeneration(generation)) ||
          generation !== authSessionGeneration
        ) {
          return
        }
        secureCredentialsMigrated = true
        authPersistenceReady = true
        await loadConnection()
          .then((connection) =>
            publishConnection(
              connection && scope && profileOwnerForConnection(connection) === ownerId
                ? connection
                : null,
              !!scope
            )
          )
          .catch(() => {})
        return
      }

      const credentials = await authRepository.migrateLegacyCredentials({
        token: hydratedState.token,
        refreshToken: hydratedState.refreshToken,
      })
      if (generation !== authSessionGeneration) return

      if (startupPlan.kind === 'browser-session') {
        // Browser sessions use cookies; legacy native token fields are no longer needed.
        useAuthStore.setState({ token: null, refreshToken: null })
        if (
          !(await persistScrubbedAuthStateForGeneration(generation)) ||
          generation !== authSessionGeneration
        )
          return
        authPersistenceReady = true
        shouldRefreshProfile = hydratedState.isAuthenticated
      } else {
        const state = useAuthStore.getState()
        const hasCredentials = !!(credentials.token || credentials.refreshToken)
        if (hasCredentials) {
          useAuthStore.setState({
            isAuthenticated: true,
            token: credentials.token,
            refreshToken: credentials.refreshToken,
            serverSession: 'unknown',
          })
        } else if (state.isAuthenticated && state.user) {
          // Keep the cached profile usable after credentials expire or disappear.
          useAuthStore.setState({ token: null, refreshToken: null, serverSession: 'invalid' })
        } else {
          useAuthStore.setState({
            isAuthenticated: false,
            user: null,
            token: null,
            refreshToken: null,
            serverSession: 'unknown',
          })
        }
        if (
          !(await persistScrubbedAuthStateForGeneration(generation)) ||
          generation !== authSessionGeneration
        )
          return
        secureCredentialsMigrated = true
        authPersistenceReady = true
        shouldRefreshProfile = hasCredentials
      }
    } catch (error) {
      if (
        startupPlan.kind !== 'browser-session' &&
        (error as { code?: string })?.code === 'SECURE_STORE_UNAVAILABLE'
      ) {
        authPersistenceReady = true
        return
      }
      throw error
    }
  } catch (error) {
    console.error('Failed to restore local startup state:', error)
    if (generation === authSessionGeneration) {
      useAuthStore.setState({ startupError: 'We couldn’t restore your local data.' })
    }
  } finally {
    useAuthStore.setState({ isStartupReady: true })
  }

  if (shouldRefreshProfile) {
    void useAuthStore
      .getState()
      .fetchUser()
      .catch(() => {})
  }
}

const ERASED_ASYNC_STORAGE_KEYS = new Set([
  'auth-storage',
  'settings-storage',
  'running-workout-storage',
  'widget-storage',
  'profile-storage-owner-v1',
  'legacy_active_db_owner',
  'legacy_active_db_import_owner',
  'legacy_training_profile',
  'user_token',
  'user_refresh_token',
  'user_data',
  'manual-offline-v1',
  'coach-notice-accepted-v1',
  activeSelfHostedProfileKey,
])
const ERASED_ASYNC_STORAGE_PREFIXES = [
  'settings-storage:',
  'running-workout-storage:',
  'widget-storage:',
  'training-profile-storage:',
  'plate-calculator:bar:',
]
let deviceEraseOperation: Promise<void> | null = null

function isOwnedTrainingDatabaseArtifact(name: string): boolean {
  return (
    name === 'active.db' ||
    /^active\.db-(?:wal|shm|journal)$/.test(name) ||
    /^profile-.*\.db(?:-(?:wal|shm|journal))?$/.test(name)
  )
}

function isOwnedAsyncStorageKey(key: string): boolean {
  return (
    key !== DEVICE_DATA_ERASE_PENDING_KEY &&
    (ERASED_ASYNC_STORAGE_KEYS.has(key) ||
      ERASED_ASYNC_STORAGE_PREFIXES.some((prefix) => key.startsWith(prefix)))
  )
}

async function eraseTrainingDatabases(): Promise<void> {
  const directory = SQLite.defaultDatabaseDirectory
  if (typeof directory !== 'string' || !directory) {
    throw new Error('The local training database directory is unavailable.')
  }
  // SQLite exposes a native path; legacy FileSystem requires a file URI.
  const directoryUri = directory.startsWith('file://') ? directory : `file://${directory}`
  const info = await FileSystem.getInfoAsync(directoryUri)
  if (!info.exists) return

  const names = await FileSystem.readDirectoryAsync(directoryUri)
  const databases = names.filter((name) => name === 'active.db' || /^profile-.*\.db$/.test(name))
  const baseUri = directoryUri.endsWith('/') ? directoryUri : `${directoryUri}/`
  for (const name of databases) {
    await SQLite.deleteDatabaseAsync(encodeURIComponent(name), directory)
    for (const suffix of ['-wal', '-shm', '-journal']) {
      await FileSystem.deleteAsync(`${baseUri}${encodeURIComponent(name + suffix)}`, {
        idempotent: true,
      })
    }
  }

  // SQLite may leave sidecars behind after an interrupted deletion.
  for (const name of names.filter(isOwnedTrainingDatabaseArtifact)) {
    if (!databases.includes(name)) {
      await FileSystem.deleteAsync(`${baseUri}${encodeURIComponent(name)}`, { idempotent: true })
    }
  }

  const remaining = (await FileSystem.readDirectoryAsync(directoryUri)).filter(
    isOwnedTrainingDatabaseArtifact
  )
  if (remaining.length > 0) {
    throw new Error('Some local training database files could not be removed.')
  }
}

async function eraseOwnedAsyncStorage(): Promise<void> {
  const keys = (await AsyncStorage.getAllKeys()).filter(isOwnedAsyncStorageKey)
  if (keys.length > 0) await AsyncStorage.multiRemove(keys)
  const remaining = (await AsyncStorage.getAllKeys()).filter(isOwnedAsyncStorageKey)
  if (remaining.length > 0) {
    throw new Error('Some saved profile or sign-in data could not be removed.')
  }
}

async function eraseAppCache(): Promise<void> {
  const directory = FileSystem.cacheDirectory
  if (!directory) return
  const info = await FileSystem.getInfoAsync(directory)
  if (info.exists) await FileSystem.deleteAsync(directory, { idempotent: true })
}

function eraseFailureMessage(error: unknown): string {
  if (error instanceof Error && error.message.trim()) return error.message
  return 'Some data could not be removed. Retry to finish clearing this device.'
}

async function runDeviceDataErase(options: {
  writeMarker: boolean
  resumeStartup: boolean
  removeMarker?: boolean
}): Promise<void> {
  if (deviceEraseOperation) return deviceEraseOperation

  deviceEraseOperation = (async () => {
    const generation = ++authSessionGeneration
    authPersistenceReady = false
    useAuthStore.setState({
      isDeviceDataErasing: true,
      deviceDataEraseError: null,
      isProfileTransitioning: true,
      isAuthenticated: false,
      user: null,
      token: null,
      refreshToken: null,
      isLoading: false,
      isProfileLoading: false,
      serverSession: 'unknown',
      startupError: null,
    })

    try {
      if (options.writeMarker) {
        await AsyncStorage.setItem(DEVICE_DATA_ERASE_PENDING_KEY, String(Date.now()))
      }
      await serializeAuthTransition(async () => {
        const pendingRequests = authRepository.invalidatePendingRequests()
        await syncEngine.pauseAndDrain()
        await pendingRequests
        await queryClient.cancelQueries()
        queryClient.clear()
        useUiStore.getState().hideFinishedCongrats()

        const erasingOwner = 'device:erase-pending'
        setActiveProfileOwner(erasingOwner)
        useAuthStore.setState({ profileOwnerId: erasingOwner })
        await suspendProfileStoresForDeviceErase(erasingOwner)
        await flushSettingsPersistence()
        await flushProfileStoragePersistence()
        await waitForSharedDatabaseDetach()
        await new Promise<void>((resolve) => setTimeout(resolve, 0))
        await cancelAllScheduledNotifications()
        await resetAllStores()
        await authRepository.removeToken()
        await authRepository.removeRefreshToken()
        await clearConnection()
        await selfHostedProfileWrites
        await eraseTrainingDatabases()
        await eraseAppCache()
        await eraseOwnedAsyncStorage()
        await resetNetworkPreferenceAfterDeviceErase()
        setActiveProfileOwner(LOCAL_PROFILE_OWNER)
        useAuthStore.setState({
          profileOwnerId: LOCAL_PROFILE_OWNER,
          legacyOwnerId: null,
          isAuthenticated: false,
          user: null,
          token: null,
          refreshToken: null,
          serverSession: 'unknown',
          isLoading: false,
          isProfileLoading: false,
          profileError: null,
          error: null,
          logoutRetryRequired: false,
          isProfileTransitioning: false,
        })
        if (options.removeMarker !== false) {
          await AsyncStorage.removeItem(DEVICE_DATA_ERASE_PENDING_KEY)
        }
      })

      if (generation !== authSessionGeneration) return
      useAuthStore.setState({ deviceDataEraseError: null })
      if (options.resumeStartup) {
        await initializeAuth(true)
        if (generation !== authSessionGeneration) return
        useAuthStore.setState({ isDeviceDataErasing: false })
      }
    } catch (error) {
      console.error('Device data erase failed:', error)
      useAuthStore.setState({
        isDeviceDataErasing: true,
        deviceDataEraseError: eraseFailureMessage(error),
        isProfileTransitioning: true,
        isAuthenticated: false,
        user: null,
        token: null,
        refreshToken: null,
        startupError: null,
      })
      throw error
    } finally {
      deviceEraseOperation = null
      if (!useAuthStore.getState().deviceDataEraseError && !options.resumeStartup) {
        useAuthStore.setState({ isDeviceDataErasing: false })
      }
    }
  })()

  return deviceEraseOperation
}
