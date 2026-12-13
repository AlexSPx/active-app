import { onProfileOwnerChange } from '../lib/profileScope'
import { Platform } from 'react-native'
import type {
  NotificationHandler,
  NotificationChannelInput,
  NotificationTriggerInput,
  NotificationContentInput,
} from 'expo-notifications'

let Notifications: typeof import('expo-notifications') | null = null
let initialized = false
const restId = 'active-rest-timer'
let scheduleGeneration = 0
let queue = Promise.resolve()

function enqueue(operation: () => Promise<void>) {
  const result = queue.then(operation)
  queue = result.catch(() => {})
  return result
}

onProfileOwnerChange(() => void cancelRestNotification())

/**
 * Lazily loads the expo-notifications module.
 * Returns null if the module is not installed.
 */
async function loadModule(): Promise<typeof import('expo-notifications') | null> {
  if (Notifications) return Notifications
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    Notifications = require('expo-notifications')
    return Notifications
  } catch {
    console.warn('expo-notifications is not installed. Notifications will be disabled.')
    Notifications = null
    return null
  }
}
/**
 * Initializes local notifications and creates the Android rest-timer channel.
 */
export async function initNotifications(): Promise<void> {
  if (initialized) return
  if (scheduleGeneration === 0) await cancelRestNotification()
  const mod = await loadModule()

  if (!mod) {
    initialized = true
    return
  }

  try {
    const handler: NotificationHandler = {
      handleNotification: async () => ({
        shouldPlaySound: true,
        shouldSetBadge: false,
        shouldShowAlert: true,
        shouldShowBanner: false,
        shouldShowList: true,
      }),
    }
    mod.setNotificationHandler(handler)

    if (Platform.OS === 'android') {
      const channelInput: NotificationChannelInput = {
        name: 'Rest Timer',
        importance: mod.AndroidImportance.HIGH,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#FF7A00',
        lockscreenVisibility: mod.AndroidNotificationVisibility.PUBLIC,
      }
      await mod.setNotificationChannelAsync('rest-timer', channelInput)
    }

    // Permissions are requested explicitly in the settings UI.
  } catch (error: unknown) {
    console.error('Failed to initialize notifications:', error)
  } finally {
    initialized = true
  }
}

// A native schedule may complete after a new intent. Serialize native mutations
// and invalidate obsolete work immediately, even while the queue is blocked.
function replaceRestNotification(deadlineMs?: number): Promise<void> {
  const generation = ++scheduleGeneration
  return enqueue(async () => {
    if (generation !== scheduleGeneration) return
    const mod = await loadModule()
    if (!mod) return

    const requests = await mod.getAllScheduledNotificationsAsync()
    for (const { identifier, content } of requests) {
      // Older versions used generated IDs and no data marker.
      if (
        identifier === restId ||
        (content.title === 'Rest complete' && content.body === 'Time to start your next set.')
      ) {
        await mod.cancelScheduledNotificationAsync(identifier)
      }
    }

    if (deadlineMs == null || generation !== scheduleGeneration) return
    const { granted } = await mod.getPermissionsAsync()
    const seconds = Math.ceil((deadlineMs - Date.now()) / 1000)
    if (!granted || generation !== scheduleGeneration || !(seconds > 0)) return

    const trigger: NotificationTriggerInput = {
      type: mod.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds,
      channelId: 'rest-timer',
    }

    const content: NotificationContentInput = {
      title: 'Rest complete',
      body: 'Time to start your next set.',
      ...(Platform.OS === 'ios' ? { sound: 'default' as const } : {}),

      priority: mod.AndroidNotificationPriority.HIGH,
      interruptionLevel: 'timeSensitive',
    }

    const id = await mod.scheduleNotificationAsync({
      identifier: restId,
      content,
      trigger,
    })
    if (generation !== scheduleGeneration) {
      await mod.cancelScheduledNotificationAsync(id)
    }
  }).catch((error) => console.error('Failed to update rest notification:', error))
}

export function scheduleRestNotification(deadlineMs: number): Promise<void> {
  return replaceRestNotification(deadlineMs)
}

export function cancelRestNotification(): Promise<void> {
  return replaceRestNotification()
}

/** Cancels every scheduled local notification as part of on-device data erasure. */
export function cancelAllScheduledNotifications(): Promise<void> {
  scheduleGeneration += 1
  return enqueue(async () => {
    const mod = await loadModule()
    if (!mod)
      throw new Error('Notifications are unavailable, so scheduled alerts could not be cleared.')
    await mod.cancelAllScheduledNotificationsAsync()
  })
}
