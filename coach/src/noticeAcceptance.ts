import AsyncStorage from '@react-native-async-storage/async-storage'

export const COACH_NOTICE_ACCEPTED_KEY = 'coach-notice-accepted-v1'

export async function readCoachNoticeAccepted(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(COACH_NOTICE_ACCEPTED_KEY)) === '1'
  } catch {
    return false
  }
}

export async function markCoachNoticeAccepted(): Promise<void> {
  await AsyncStorage.setItem(COACH_NOTICE_ACCEPTED_KEY, '1')
}
