import { useState } from 'react'
import { useRouter } from 'expo-router'
import { ScrollView, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Button, UiText } from '../../components/ui/Controls'
import NotificationPermissions from '../../components/NotificationPermissions'
import { SetupArt } from '../../features/onboarding/components/SetupArt'

export default function SetupNotifications() {
  const router = useRouter()
  const [status, setStatus] = useState({ notifications: false, alarms: false })
  const finish = () => {
    if (router.canDismiss()) router.dismissAll()
    router.replace('/(tabs)')
  }
  return (
    <SafeAreaView edges={['top']} style={{ flex: 1 }}>
      <View className="mx-auto w-full max-w-[460px] flex-1 px-page pb-field">
        <ScrollView
          contentContainerStyle={{
            flexGrow: 1,
            justifyContent: 'center',
            paddingVertical: 16,
            gap: 14,
          }}
        >
          <SetupArt kind="notifications" />
          <UiText accessibilityRole="header" textRole="screenTitle">
            Stay on track
          </UiText>
          <UiText textRole="bodyMuted">You can change these permissions later in Settings.</UiText>
          <NotificationPermissions onboarding onStatusChange={setStatus} />
        </ScrollView>
        <Button
          shape="pill"
          variant={status.notifications ? 'primary' : 'secondary'}
          onPress={finish}
        >
          {status.notifications ? 'Finish setup' : 'Not now'}
        </Button>
      </View>
    </SafeAreaView>
  )
}
