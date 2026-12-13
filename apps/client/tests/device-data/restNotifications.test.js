const expo = require('expo-notifications')
const { setActiveProfileOwner } = require('../../lib/profileScope')
const {
  initNotifications,
  scheduleRestNotification,
  cancelRestNotification,
} = require('../../services/notificationService')

jest.mock('expo-notifications', () => ({
  SchedulableTriggerInputTypes: { TIME_INTERVAL: 'timeInterval' },
  AndroidNotificationPriority: { HIGH: 'high' },
  getPermissionsAsync: jest.fn(async () => ({ granted: true })),
  setNotificationHandler: jest.fn(),
  getAllScheduledNotificationsAsync: jest.fn(),
  scheduleNotificationAsync: jest.fn(),
  cancelScheduledNotificationAsync: jest.fn(),
}))

const pending = new Map()
const reminder = { identifier: 'water', content: { title: 'Drink water' } }
beforeEach(() => {
  pending.clear()
  pending.set(reminder.identifier, reminder)
  expo.getAllScheduledNotificationsAsync.mockImplementation(async () => [...pending.values()])
  expo.cancelScheduledNotificationAsync.mockImplementation(async (id) => pending.delete(id))
  expo.scheduleNotificationAsync.mockImplementation(async (request) => {
    pending.set(request.identifier, request)
    return request.identifier
  })
})

test('restart removes orphaned rest alerts including pre-upgrade IDs only', async () => {
  pending.set('legacy', {
    identifier: 'legacy',
    content: { title: 'Rest complete', body: 'Time to start your next set.' },
  })
  pending.set('active-rest-timer', { identifier: 'active-rest-timer', content: {} })
  await initNotifications()
  expect([...pending.values()]).toEqual([reminder])
})

test.each(['extend', 'skip', 'switch profile'])(
  '%s while native scheduling is pending',
  async (action) => {
    let release
    let started
    const ready = new Promise((resolve) => {
      started = resolve
    })
    expo.scheduleNotificationAsync.mockImplementationOnce((request) => {
      started()
      return new Promise((resolve) => {
        release = () => {
          pending.set('late', request)
          resolve('late')
        }
      })
    })
    const deadline = Date.now() + 60000
    const first = scheduleRestNotification(deadline)
    await ready
    const second = scheduleRestNotification(deadline + 15000)
    const last =
      action === 'extend'
        ? scheduleRestNotification(deadline + 30000)
        : action === 'skip'
          ? cancelRestNotification()
          : setActiveProfileOwner('account:synthetic')
    release()
    await Promise.all([first, second, last])
    if (action === 'extend') {
      expect(pending.get('active-rest-timer').trigger.seconds).toBe(90)
      await cancelRestNotification()
    }
    expect([...pending.values()]).toEqual([reminder])
  }
)

test('denied permission or expired deadline clears the previous timer without prompting', async () => {
  await scheduleRestNotification(Date.now() + 60000)
  expect(pending.size).toBe(2)
  expo.getPermissionsAsync.mockResolvedValueOnce({ granted: false })
  await scheduleRestNotification(Date.now() + 75000)
  await scheduleRestNotification(Date.now() - 1000)
  expect([...pending.values()]).toEqual([reminder])
})
