import AsyncStorage from '@react-native-async-storage/async-storage'
import { Platform } from 'react-native'
import { config, getApiUrl } from '../config/api'
import type {
  ApiError,
  LoginRequest,
  LoginResponse,
  User,
  UpdateUserRequest,
  ApiExercise,
  ApiWorkout,
  CreateWorkoutRequest,
  UpdateWorkoutRequest,
  WorkoutRecordRequest,
  WorkoutRecord,
  WorkoutRecordResponse,
  RegisterRequest,
  ExerciseLogResponse,
  WorkoutDeleteRequest,
  WorkoutDeleteAck,
} from '../types/api'
import type {
  Routine,
  CreateRoutineRequest,
  UpdateRoutineRequest,
  RoutineDeleteRequest,
  RoutineDeleteAck,
} from '../types/routine'
import { networkPolicy } from '../stores/networkStore'
import { launchFacade } from '../features/launch/launchFacade'

// Re-export types for backward compatibility
export type {
  ApiError,
  LoginRequest,
  LoginResponse,
  User,
  UpdateUserRequest,
  ApiExercise,
  ApiWorkout,
  CreateWorkoutRequest,
  WorkoutRecordRequest,
  WorkoutRecord,
} from '../types/api'

const isWeb = Platform.OS === 'web'
const shouldLogApi = process.env.NODE_ENV === 'development'

interface SecureStoreModule {
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: number
  getItemAsync(key: string): Promise<string | null>
  setItemAsync(key: string, value: string, options?: { keychainAccessible: number }): Promise<void>
  deleteItemAsync(key: string): Promise<void>
}

let secureStorePromise: Promise<SecureStoreModule> | null = null

function secureStoreUnavailableError(cause?: unknown): Error & { code: string } {
  const error = Object.assign(
    new Error('Secure credential storage is unavailable in this app build'),
    { code: 'SECURE_STORE_UNAVAILABLE' }
  )
  if (cause !== undefined) Object.assign(error, { cause })
  return error
}

function loadSecureStore(): Promise<SecureStoreModule> {
  if (!secureStorePromise) {
    secureStorePromise = Promise.resolve().then(() => {
      try {
        const { requireOptionalNativeModule } = require('expo-modules-core') as {
          requireOptionalNativeModule(name: string): unknown
        }
        if (!requireOptionalNativeModule('ExpoSecureStore')) {
          throw secureStoreUnavailableError()
        }
        // Load only when native credentials are actually used so web remains cookie-only.
        const secureStore = require('expo-secure-store') as SecureStoreModule
        if (
          typeof secureStore.getItemAsync !== 'function' ||
          typeof secureStore.setItemAsync !== 'function' ||
          typeof secureStore.deleteItemAsync !== 'function'
        ) {
          throw new Error('Expo SecureStore is not available')
        }
        return secureStore
      } catch (error) {
        if ((error as { code?: string })?.code === 'SECURE_STORE_UNAVAILABLE') throw error
        throw secureStoreUnavailableError(error)
      }
    })
  }
  return secureStorePromise
}

function writeSecureCredential(
  secureStore: SecureStoreModule,
  key: string,
  value: string
): Promise<void> {
  return secureStore.setItemAsync(key, value, {
    keychainAccessible: secureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  })
}

async function removeLegacyCredentialKeys(token: string | null, refreshToken: string | null) {
  try {
    await AsyncStorage.multiRemove([config.STORAGE_KEYS.TOKEN, config.STORAGE_KEYS.REFRESH_TOKEN])
  } catch (error) {
    await Promise.allSettled([
      token === null ? Promise.resolve() : AsyncStorage.setItem(config.STORAGE_KEYS.TOKEN, token),
      refreshToken === null
        ? Promise.resolve()
        : AsyncStorage.setItem(config.STORAGE_KEYS.REFRESH_TOKEN, refreshToken),
    ])
    throw error
  }
}

interface RequestLogContext {
  method: string
  url: string
}

const idempotencyHeaders = (key?: string) => (key ? { 'Idempotency-Key': key } : undefined)

class ApiService {
  private unauthorizedHandler?: () => void
  private isRefreshing = false
  private refreshSubscribers: ((token: string | null, error?: unknown) => void)[] = []
  private credentialGeneration = 0
  private credentialWrites: Promise<void> = Promise.resolve()
  private credentialTransition = false
  private activeFetches = new Map<AbortController, Promise<void>>()

  constructor() {
    networkPolicy.subscribe(() => {
      if (networkPolicy.isOffline) {
        for (const controller of this.activeFetches.keys()) controller.abort()
      }
    })
  }

  private serializeCredentialWrite<T>(operation: () => Promise<T>): Promise<T> {
    const result = this.credentialWrites.then(operation)
    this.credentialWrites = result.then(
      () => undefined,
      () => undefined
    )
    return result
  }

  private async persistRefreshedCredentials(
    token: string,
    refreshToken: string,
    generation: number
  ): Promise<boolean> {
    if (isWeb) return generation === this.credentialGeneration
    return this.serializeCredentialWrite(async () => {
      if (generation !== this.credentialGeneration) return false
      const secureStore = await loadSecureStore()
      await writeSecureCredential(secureStore, config.STORAGE_KEYS.TOKEN, token)
      if (generation !== this.credentialGeneration) return false
      await writeSecureCredential(secureStore, config.STORAGE_KEYS.REFRESH_TOKEN, refreshToken)
      return generation === this.credentialGeneration
    })
  }

  private authSessionChangedError(): Error {
    return Object.assign(new Error('Authentication changed before the request could be retried'), {
      code: 'AUTH_SESSION_CHANGED',
    })
  }

  private async removeCredential(key: string): Promise<void> {
    let secureStore: SecureStoreModule
    try {
      secureStore = await loadSecureStore()
    } catch (error) {
      if ((error as { code?: string })?.code !== 'SECURE_STORE_UNAVAILABLE') throw error
      await AsyncStorage.removeItem(key)
      return
    }
    await secureStore.deleteItemAsync(key)
    await AsyncStorage.removeItem(key)
  }

  private async getCredential(key: string): Promise<string | null> {
    if (isWeb) return null
    try {
      return await this.serializeCredentialWrite(async () =>
        (await loadSecureStore()).getItemAsync(key)
      )
    } catch (error) {
      if ((error as { code?: string })?.code === 'SECURE_STORE_UNAVAILABLE') return null
      throw error
    }
  }

  setUnauthorizedHandler(handler: () => void) {
    this.unauthorizedHandler = handler
  }

  async invalidatePendingRequests(): Promise<void> {
    this.credentialGeneration += 1
    this.credentialTransition = true
    const activeFetches = [...this.activeFetches.entries()]
    for (const [controller] of activeFetches) controller.abort()
    await Promise.all(activeFetches.map(([, settled]) => settled))
    await this.credentialWrites
  }

  resumePendingRequests(): void {
    this.credentialTransition = false
  }

  private async getAuthHeaders(): Promise<HeadersInit> {
    const headers: HeadersInit = {
      'Content-Type': 'application/json',
      // Standard header to indicate platform - server can use this to decide
      // whether to return tokens in body (native) or set httpOnly cookies (web)
      'X-Platform': isWeb ? 'web' : 'native',
      ...(process.env.NODE_ENV === 'development' && { 'ngrok-skip-browser-warning': 'true' }),
    }

    // On web, authentication is handled via httpOnly cookies
    // On native, we need to include the Bearer token
    if (!isWeb) {
      const token = await this.getToken()
      if (token) {
        headers.Authorization = `Bearer ${token}`
      }
    }

    return headers
  }

  /**
   * Get fetch options with appropriate credentials for the platform.
   * Web requests include credentials to send/receive httpOnly cookies.
   */
  private getFetchOptions(options: RequestInit = {}): RequestInit {
    if (isWeb) {
      return {
        ...options,
        credentials: 'include', // Required for httpOnly cookies
      }
    }
    return options
  }

  private logRequest({ method, url }: RequestLogContext) {
    if (!shouldLogApi) return
    console.log(`[API] ${method} ${url}`)
  }

  private logResponse({ method, url }: RequestLogContext, response: Response) {
    if (!shouldLogApi) return
    console.log(`[API] ${method} ${url} -> ${response.status}`)
  }

  private logFailure(
    { method, url }: RequestLogContext,
    details: { status?: number; message?: string; code?: string }
  ) {
    if (!shouldLogApi) return
    console.error(`[API] ${method} ${url} failed`, details)
  }

  private createTimeoutError(url: string): ApiError {
    const error: ApiError = new Error(`Request timed out after ${config.REQUEST_TIMEOUT}ms: ${url}`)
    error.status = 408
    error.code = 'REQUEST_TIMEOUT'
    return error
  }

  private async beginNetworkRequest(expectedGeneration?: number): Promise<number> {
    launchFacade.api.assertBackendRequestsAllowed()
    await networkPolicy.ready()
    return networkPolicy.assertOnline(expectedGeneration)
  }

  private async fetchWithTimeout<T>(
    url: string,
    options: RequestInit,
    credentialGeneration: number,
    policyGeneration: number,
    consumeResponse: (response: Response) => Promise<T>
  ): Promise<T> {
    const controller = new AbortController()
    let finishRequest!: () => void
    const settled = new Promise<void>((resolve) => {
      finishRequest = resolve
    })
    this.activeFetches.set(controller, settled)
    let timedOut = false
    const abortHandler = () => controller.abort()
    options.signal?.addEventListener('abort', abortHandler)
    if (options.signal?.aborted) controller.abort()
    const timeoutId = setTimeout(() => {
      timedOut = true
      controller.abort()
    }, config.REQUEST_TIMEOUT)

    try {
      networkPolicy.assertOnline(policyGeneration)
      const response = await fetch(url, {
        ...options,
        signal: controller.signal,
      })
      if (credentialGeneration !== this.credentialGeneration) throw this.authSessionChangedError()
      networkPolicy.assertOnline(policyGeneration)
      const result = await consumeResponse(response)
      networkPolicy.assertOnline(policyGeneration)
      return result
    } catch (error) {
      if ((error as Error)?.name === 'AbortError') {
        networkPolicy.assertOnline(policyGeneration)
        if (credentialGeneration !== this.credentialGeneration) {
          throw this.authSessionChangedError()
        }
        if (timedOut) throw this.createTimeoutError(url)
      }
      throw error
    } finally {
      clearTimeout(timeoutId)
      options.signal?.removeEventListener('abort', abortHandler)
      this.activeFetches.delete(controller)
      finishRequest()
    }
  }

  private async handleResponse<T>(
    response: Response,
    context: RequestLogContext,
    credentialGeneration: number,
    policyGeneration: number,
    skipUnauthorizedHandler = false
  ): Promise<T> {
    this.logResponse(context, response)

    if (!response.ok) {
      const error: ApiError = new Error(`API Error: ${response.status}`)
      error.status = response.status

      try {
        const errorData = await response.json()
        error.message = errorData.message || error.message
        error.code = errorData.code
        error.currentVersion = errorData.currentVersion
      } catch (parseError) {
        if ((parseError as Error)?.name === 'AbortError') throw parseError
        error.message = response.statusText || error.message
      }

      if (credentialGeneration !== this.credentialGeneration) {
        throw this.authSessionChangedError()
      }
      networkPolicy.assertOnline(policyGeneration)

      // On unauthorized globally signal handler after parsing the response.
      // Skip when the caller will handle 401 with token refresh.
      if (response.status === 401 && this.unauthorizedHandler && !skipUnauthorizedHandler) {
        try {
          this.unauthorizedHandler()
        } catch (e) {
          console.error('Unauthorized handler error:', e)
        }
      }

      this.logFailure(context, {
        status: error.status,
        message: error.message,
        code: error.code,
      })

      throw error
    }

    let data: T
    try {
      data = await response.json()
    } catch (parseError) {
      if ((parseError as Error)?.name === 'AbortError') throw parseError
      if (credentialGeneration !== this.credentialGeneration) {
        throw this.authSessionChangedError()
      }
      networkPolicy.assertOnline(policyGeneration)
      // If response is not JSON, return empty object
      return {} as T
    }
    if (credentialGeneration !== this.credentialGeneration) {
      throw this.authSessionChangedError()
    }
    networkPolicy.assertOnline(policyGeneration)
    return data
  }

  private async request<T>(url: string, options: RequestInit = {}): Promise<T> {
    const policyGeneration = await this.beginNetworkRequest()
    const credentialGeneration = this.credentialGeneration
    const method = options.method || 'GET'
    const context: RequestLogContext = { method, url }
    const headers = (await this.getAuthHeaders()) as Record<string, string>
    networkPolicy.assertOnline(policyGeneration)
    if (options.headers) {
      Object.assign(headers, options.headers)
    }
    if (credentialGeneration !== this.credentialGeneration) throw this.authSessionChangedError()

    const fetchOptions = this.getFetchOptions({ ...options, headers })
    this.logRequest(context)
    try {
      return await this.fetchWithTimeout(
        url,
        fetchOptions,
        credentialGeneration,
        policyGeneration,
        (response) =>
          this.handleResponse<T>(response, context, credentialGeneration, policyGeneration, true)
      )
    } catch (error) {
      if ((error as ApiError)?.status !== 401) throw error
    }

    // The initial response is consumed and cleaned up before refresh starts.
    if (credentialGeneration !== this.credentialGeneration) throw this.authSessionChangedError()
    networkPolicy.assertOnline(policyGeneration)
    if (this.credentialTransition) throw this.authSessionChangedError()
    if (!this.isRefreshing) {
      this.isRefreshing = true
      try {
        const { token, refreshToken } = await this.refreshToken(
          credentialGeneration,
          policyGeneration
        )
        networkPolicy.assertOnline(policyGeneration)
        if (credentialGeneration !== this.credentialGeneration) {
          throw this.authSessionChangedError()
        }
        const persisted = await this.persistRefreshedCredentials(
          token,
          refreshToken,
          credentialGeneration
        )
        networkPolicy.assertOnline(policyGeneration)
        if (!persisted || credentialGeneration !== this.credentialGeneration) {
          throw this.authSessionChangedError()
        }
        if (!isWeb && token) headers.Authorization = `Bearer ${token}`
        this.onRefreshed(token ?? null)
      } catch (error) {
        this.onRefreshFailed(error)
        if (
          (error as ApiError)?.status === 401 &&
          credentialGeneration === this.credentialGeneration &&
          this.unauthorizedHandler
        ) {
          this.unauthorizedHandler()
        }
        throw error
      } finally {
        this.isRefreshing = false
      }

      // Refresh is complete before retrying, so later 401s cannot miss its broadcast.
      if (credentialGeneration !== this.credentialGeneration) {
        throw this.authSessionChangedError()
      }
      networkPolicy.assertOnline(policyGeneration)
      const retryFetchOptions = this.getFetchOptions({ ...options, headers })
      this.logRequest(context)
      return this.fetchWithTimeout(
        url,
        retryFetchOptions,
        credentialGeneration,
        policyGeneration,
        (response) =>
          this.handleResponse<T>(response, context, credentialGeneration, policyGeneration)
      )
    }

    return new Promise((resolve, reject) => {
      this.addRefreshSubscriber(async (token, error) => {
        if (error) {
          reject(error)
          return
        }
        if (credentialGeneration !== this.credentialGeneration) {
          reject(this.authSessionChangedError())
          return
        }
        try {
          networkPolicy.assertOnline(policyGeneration)
        } catch (policyError) {
          reject(policyError)
          return
        }
        if (!isWeb && !token) {
          reject(new Error('Token refresh failed'))
          return
        }
        try {
          if (!isWeb && token) headers.Authorization = `Bearer ${token}`
          const retryFetchOptions = this.getFetchOptions({ ...options, headers })
          this.logRequest(context)
          resolve(
            await this.fetchWithTimeout(
              url,
              retryFetchOptions,
              credentialGeneration,
              policyGeneration,
              (response) =>
                this.handleResponse<T>(response, context, credentialGeneration, policyGeneration)
            )
          )
        } catch (error) {
          reject(error)
        }
      })
    })
  }

  private async requestWithoutRefresh<T>(
    url: string,
    options: RequestInit = {},
    skipUnauthorizedHandler = false,
    expectedPolicyGeneration?: number
  ): Promise<T> {
    const policyGeneration = await this.beginNetworkRequest(expectedPolicyGeneration)
    const credentialGeneration = this.credentialGeneration
    const method = options.method || 'GET'
    const context: RequestLogContext = { method, url }
    const headers = (await this.getAuthHeaders()) as Record<string, string>
    networkPolicy.assertOnline(policyGeneration)
    if (options.headers) {
      Object.assign(headers, options.headers)
    }
    if (credentialGeneration !== this.credentialGeneration) throw this.authSessionChangedError()

    this.logRequest(context)
    return this.fetchWithTimeout(
      url,
      this.getFetchOptions({ ...options, headers }),
      credentialGeneration,
      policyGeneration,
      (response) =>
        this.handleResponse<T>(
          response,
          context,
          credentialGeneration,
          policyGeneration,
          skipUnauthorizedHandler
        )
    )
  }

  private async requestText(
    url: string,
    options: RequestInit = {},
    includeAuth = true
  ): Promise<string> {
    const policyGeneration = await this.beginNetworkRequest()
    const credentialGeneration = this.credentialGeneration
    const method = options.method || 'GET'
    const context: RequestLogContext = { method, url }
    const headers = (
      includeAuth
        ? await this.getAuthHeaders()
        : {
            'Content-Type': 'application/json',
            'X-Platform': isWeb ? 'web' : 'native',
            ...(process.env.NODE_ENV === 'development' && { 'ngrok-skip-browser-warning': 'true' }),
          }
    ) as Record<string, string>
    networkPolicy.assertOnline(policyGeneration)
    if (options.headers) {
      Object.assign(headers, options.headers)
    }
    if (credentialGeneration !== this.credentialGeneration) throw this.authSessionChangedError()

    this.logRequest(context)
    return this.fetchWithTimeout(
      url,
      this.getFetchOptions({ ...options, headers }),
      credentialGeneration,
      policyGeneration,
      async (response) => {
        this.logResponse(context, response)

        if (!response.ok) {
          const error: ApiError = new Error(`API Error: ${response.status}`)
          error.status = response.status
          error.message = response.statusText || error.message
          this.logFailure(context, { status: error.status, message: error.message })
          throw error
        }

        const text = await response.text()
        networkPolicy.assertOnline(policyGeneration)
        if (credentialGeneration !== this.credentialGeneration) throw this.authSessionChangedError()
        return text
      }
    )
  }

  async login(credentials: LoginRequest): Promise<LoginResponse> {
    const url = getApiUrl(config.API_ENDPOINTS.AUTH.LOGIN)
    return this.requestWithoutRefresh<LoginResponse>(url, {
      method: 'POST',
      body: JSON.stringify(credentials),
    })
  }

  async getUser(): Promise<User> {
    const url = getApiUrl(config.API_ENDPOINTS.USER.ME)

    return this.request<User>(url, {
      method: 'GET',
    })
  }

  async deleteAccount(): Promise<void> {
    const url = getApiUrl(config.API_ENDPOINTS.USER.ME)

    return this.request<void>(url, {
      method: 'DELETE',
    })
  }

  async updateCurrentUser(payload: UpdateUserRequest): Promise<User> {
    const url = getApiUrl(config.API_ENDPOINTS.USER.ME)

    // Build body: include only defined and non-null fields; ignore blank timezone
    const bodyEntries = Object.entries(payload).filter(([key, value]) => {
      if (value === undefined || value === null) return false
      if (key === 'timezone' && typeof value === 'string' && value.trim() === '') return false
      return true
    })

    const body = Object.fromEntries(bodyEntries)

    return this.request<User>(url, {
      method: 'PATCH',
      body: JSON.stringify(body),
    })
  }

  async setToken(token: string): Promise<void> {
    this.credentialGeneration += 1
    if (isWeb) return
    await this.serializeCredentialWrite(() =>
      loadSecureStore().then((secureStore) =>
        writeSecureCredential(secureStore, config.STORAGE_KEYS.TOKEN, token)
      )
    )
  }

  async getToken(): Promise<string | null> {
    return this.getCredential(config.STORAGE_KEYS.TOKEN)
  }

  async removeToken(): Promise<void> {
    this.credentialGeneration += 1
    if (isWeb) return
    await this.serializeCredentialWrite(() => this.removeCredential(config.STORAGE_KEYS.TOKEN))
  }

  async setRefreshToken(token: string): Promise<void> {
    this.credentialGeneration += 1
    if (isWeb) return
    await this.serializeCredentialWrite(() =>
      loadSecureStore().then((secureStore) =>
        writeSecureCredential(secureStore, config.STORAGE_KEYS.REFRESH_TOKEN, token)
      )
    )
  }

  async getRefreshToken(): Promise<string | null> {
    return this.getCredential(config.STORAGE_KEYS.REFRESH_TOKEN)
  }

  async removeRefreshToken(): Promise<void> {
    this.credentialGeneration += 1
    if (isWeb) return
    await this.serializeCredentialWrite(() =>
      this.removeCredential(config.STORAGE_KEYS.REFRESH_TOKEN)
    )
  }

  async migrateLegacyCredentials(authState: {
    token: string | null
    refreshToken: string | null
  }): Promise<{ token: string | null; refreshToken: string | null }> {
    if (isWeb) {
      const [legacyToken, legacyRefreshToken] = await Promise.all([
        AsyncStorage.getItem(config.STORAGE_KEYS.TOKEN),
        AsyncStorage.getItem(config.STORAGE_KEYS.REFRESH_TOKEN),
      ])
      await removeLegacyCredentialKeys(legacyToken, legacyRefreshToken)
      return { token: null, refreshToken: null }
    }

    this.credentialGeneration += 1
    const generation = this.credentialGeneration
    return this.serializeCredentialWrite(async () => {
      if (generation !== this.credentialGeneration) throw this.authSessionChangedError()

      const secureStore = await loadSecureStore()
      const [storedToken, storedRefreshToken, legacyToken, legacyRefreshToken] = await Promise.all([
        secureStore.getItemAsync(config.STORAGE_KEYS.TOKEN),
        secureStore.getItemAsync(config.STORAGE_KEYS.REFRESH_TOKEN),
        AsyncStorage.getItem(config.STORAGE_KEYS.TOKEN),
        AsyncStorage.getItem(config.STORAGE_KEYS.REFRESH_TOKEN),
      ])
      const token = legacyToken ?? storedToken ?? authState.token
      const refreshToken = legacyRefreshToken ?? storedRefreshToken ?? authState.refreshToken

      if (generation !== this.credentialGeneration) throw this.authSessionChangedError()
      if (token) await writeSecureCredential(secureStore, config.STORAGE_KEYS.TOKEN, token)
      if (generation !== this.credentialGeneration) throw this.authSessionChangedError()
      if (refreshToken) {
        await writeSecureCredential(secureStore, config.STORAGE_KEYS.REFRESH_TOKEN, refreshToken)
      }
      if (generation !== this.credentialGeneration) throw this.authSessionChangedError()

      await removeLegacyCredentialKeys(legacyToken, legacyRefreshToken)

      return { token, refreshToken }
    })
  }

  private onRefreshed(token: string | null) {
    this.refreshSubscribers.forEach((callback) => callback(token))
    this.refreshSubscribers = []
  }

  private onRefreshFailed(error: unknown) {
    this.refreshSubscribers.forEach((callback) => callback(null, error))
    this.refreshSubscribers = []
  }

  private addRefreshSubscriber(callback: (token: string | null, error?: unknown) => void) {
    this.refreshSubscribers.push(callback)
  }

  async refreshToken(
    credentialGeneration = this.credentialGeneration,
    expectedPolicyGeneration?: number
  ): Promise<LoginResponse> {
    const policyGeneration = await this.beginNetworkRequest(expectedPolicyGeneration)
    if (this.credentialTransition) throw this.authSessionChangedError()
    const url = getApiUrl(config.API_ENDPOINTS.AUTH.REFRESH)

    // On web, refresh token is sent via httpOnly cookie automatically
    // On native, we need to send it in the request body
    let body: string | undefined
    if (!isWeb) {
      const refreshToken = await this.getRefreshToken()
      networkPolicy.assertOnline(policyGeneration)
      if (credentialGeneration !== this.credentialGeneration) {
        throw this.authSessionChangedError()
      }
      if (!refreshToken) {
        const error: ApiError = new Error('No refresh token available')
        error.status = 401
        throw error
      }
      body = JSON.stringify({ refreshToken })
    }
    if (credentialGeneration !== this.credentialGeneration) {
      throw this.authSessionChangedError()
    }

    return this.requestWithoutRefresh<LoginResponse>(
      url,
      {
        method: 'POST',
        body,
      },
      true,
      policyGeneration
    )
  }

  async getExerciseCatalog(): Promise<unknown> {
    return this.request<unknown>(getApiUrl(config.API_ENDPOINTS.EXERCISES.CATALOG), {
      method: 'GET',
      headers: { 'X-Active-Contract-Version': '1' },
    })
  }

  async searchExercises(query: string): Promise<ApiExercise[]> {
    const url = new URL(getApiUrl(config.API_ENDPOINTS.EXERCISES.SEARCH))
    url.searchParams.append('name', query)

    return this.request<ApiExercise[]>(url.toString(), {
      method: 'GET',
      headers: { 'X-Active-Contract-Version': '1' },
    })
  }

  async createWorkout(
    workoutData: CreateWorkoutRequest,
    idempotencyKey?: string
  ): Promise<{ id: string; version?: number }> {
    const url = getApiUrl(config.API_ENDPOINTS.WORKOUTS.CREATE)

    return this.request<{ id: string; version?: number }>(url, {
      method: 'POST',
      headers: { ...idempotencyHeaders(idempotencyKey), 'X-Active-Contract-Version': '1' },
      body: JSON.stringify(workoutData),
    })
  }

  async getWorkouts(): Promise<ApiWorkout[]> {
    const url = getApiUrl(config.API_ENDPOINTS.WORKOUTS.LIST)

    return this.request<ApiWorkout[]>(url, {
      method: 'GET',
      headers: { 'X-Active-Contract-Version': '1' },
    })
  }

  async recordWorkout(
    workoutRecord: WorkoutRecordRequest,
    idempotencyKey?: string
  ): Promise<WorkoutRecordResponse> {
    const url = getApiUrl(config.API_ENDPOINTS.WORKOUTS.RECORD)

    return this.request<WorkoutRecordResponse>(url, {
      method: 'POST',
      headers: idempotencyHeaders(idempotencyKey),
      body: JSON.stringify({
        ...workoutRecord,
        exerciseRecords: workoutRecord.exerciseRecords.map(
          ({ supersetWithNext, ...exercise }) => exercise
        ),
      }),
    })
  }

  async updateWorkout(
    workoutId: string,
    payload: UpdateWorkoutRequest,
    idempotencyKey?: string
  ): Promise<ApiWorkout> {
    const base = config.API_ENDPOINTS.WORKOUTS.UPDATE
    const url = getApiUrl(`${base}/${encodeURIComponent(workoutId)}`)

    return this.request<ApiWorkout>(url, {
      method: 'PUT',
      headers: { ...idempotencyHeaders(idempotencyKey), 'X-Active-Contract-Version': '1' },
      body: JSON.stringify(payload),
    })
  }

  async getWorkoutRecords(): Promise<WorkoutRecord[]> {
    const url = getApiUrl(config.API_ENDPOINTS.WORKOUTS.RECORD)

    return this.request<WorkoutRecord[]>(url, {
      method: 'GET',
    })
  }

  async deleteWorkoutRecord(recordId: string, idempotencyKey?: string): Promise<void> {
    const base = config.API_ENDPOINTS.WORKOUTS.RECORD
    const url = getApiUrl(`${base}/${encodeURIComponent(recordId)}`)

    return this.request<void>(url, {
      method: 'DELETE',
      headers: idempotencyHeaders(idempotencyKey),
    })
  }

  async deleteWorkout(
    request: WorkoutDeleteRequest | string,
    idempotencyKey?: string
  ): Promise<WorkoutDeleteAck | void> {
    const base = config.API_ENDPOINTS.WORKOUTS.DELETE
    const input = typeof request === 'string' ? { id: request } : request
    const url = new URL(getApiUrl(`${base}/${encodeURIComponent(input.id)}`))
    if (input.baseVersion !== undefined) {
      url.searchParams.set('baseVersion', String(input.baseVersion))
    }

    return this.request<WorkoutDeleteAck | void>(url.toString(), {
      method: 'DELETE',
      headers: { ...idempotencyHeaders(idempotencyKey), 'X-Active-Contract-Version': '1' },
    })
  }

  async signup(payload: RegisterRequest): Promise<LoginResponse> {
    const url = getApiUrl(config.API_ENDPOINTS.AUTH.SIGNUP)
    return this.requestWithoutRefresh<LoginResponse>(url, {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  }

  async googleLogin(idToken: string): Promise<LoginResponse> {
    const url = getApiUrl(`${config.API_ENDPOINTS.AUTH.BASE}/google`)
    return this.requestWithoutRefresh<LoginResponse>(url, {
      method: 'POST',
      body: JSON.stringify({ idToken }),
    })
  }

  async workosLogin(code: string): Promise<LoginResponse> {
    const url = new URL(getApiUrl(config.API_ENDPOINTS.AUTH.WORKOS))
    url.searchParams.append('code', code)
    return this.requestWithoutRefresh<LoginResponse>(url.toString(), {
      method: 'POST',
    })
  }

  async linkGoogleAccount(idToken: string): Promise<void> {
    const url = getApiUrl(`${config.API_ENDPOINTS.USER.ME}/link-google`)

    return this.request<void>(url, {
      method: 'POST',
      body: JSON.stringify({ idToken }),
    })
  }

  async getExerciseLogs(exerciseId: string): Promise<ExerciseLogResponse[]> {
    const url = getApiUrl(
      `${config.API_ENDPOINTS.EXERCISES.LOGS}/${encodeURIComponent(exerciseId)}/logs`
    )

    return this.request<ExerciseLogResponse[]>(url, {
      method: 'GET',
    })
  }

  async getRoutines(): Promise<Routine[]> {
    const url = getApiUrl(config.API_ENDPOINTS.ROUTINES.LIST)

    return this.request<Routine[]>(url, {
      method: 'GET',
    })
  }

  async getRoutine(routineId: string): Promise<Routine> {
    const base = config.API_ENDPOINTS.ROUTINES.UPDATE
    const url = getApiUrl(`${base}/${encodeURIComponent(routineId)}`)

    return this.request<Routine>(url, {
      method: 'GET',
    })
  }

  async getActiveRoutine(): Promise<Routine> {
    const url = getApiUrl(config.API_ENDPOINTS.ROUTINES.ACTIVE)

    return this.request<Routine>(url, {
      method: 'GET',
    })
  }

  async createRoutine(payload: CreateRoutineRequest, idempotencyKey?: string): Promise<Routine> {
    const url = getApiUrl(config.API_ENDPOINTS.ROUTINES.CREATE)

    return this.request<Routine>(url, {
      method: 'POST',
      headers: idempotencyHeaders(idempotencyKey),
      body: JSON.stringify(payload),
    })
  }

  async updateRoutine(
    routineId: string,
    payload: UpdateRoutineRequest,
    idempotencyKey?: string
  ): Promise<Routine> {
    const base = config.API_ENDPOINTS.ROUTINES.UPDATE
    const url = getApiUrl(`${base}/${encodeURIComponent(routineId)}`)

    return this.request<Routine>(url, {
      method: 'PUT',
      headers: idempotencyHeaders(idempotencyKey),
      body: JSON.stringify(payload),
    })
  }

  async deleteRoutine(
    request: RoutineDeleteRequest | string,
    idempotencyKey?: string
  ): Promise<RoutineDeleteAck | void> {
    const base = config.API_ENDPOINTS.ROUTINES.DELETE
    const input = typeof request === 'string' ? { id: request } : request
    const url = new URL(getApiUrl(`${base}/${encodeURIComponent(input.id)}`))
    if (input.baseVersion !== undefined) {
      url.searchParams.set('baseVersion', String(input.baseVersion))
    }
    if ('profileBaseVersion' in input && input.profileBaseVersion !== undefined) {
      url.searchParams.set('profileBaseVersion', String(input.profileBaseVersion))
    }

    return this.request<RoutineDeleteAck | void>(url.toString(), {
      method: 'DELETE',
      headers: idempotencyHeaders(idempotencyKey),
    })
  }
  async getTermsOfService(): Promise<string> {
    const url = getApiUrl(config.API_ENDPOINTS.LEGAL.TERMS)
    return this.requestText(url, {
      method: 'GET',
      headers: {
        'Content-Type': 'text/markdown',
        'X-Platform': isWeb ? 'web' : 'native',
      },
    })
  }

  async getPrivacyPolicy(): Promise<string> {
    const url = getApiUrl(config.API_ENDPOINTS.LEGAL.PRIVACY)
    return this.requestText(url, {
      method: 'GET',
      headers: {
        'Content-Type': 'text/markdown',
        'X-Platform': isWeb ? 'web' : 'native',
      },
    })
  }

  async probeAvailability(): Promise<void> {
    const url = getApiUrl(config.API_ENDPOINTS.LEGAL.PRIVACY)
    await this.requestText(url, { method: 'GET' }, false)
  }
}

export const apiService = new ApiService()
