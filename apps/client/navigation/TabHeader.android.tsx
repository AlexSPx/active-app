import { Host, Icon, IconButton, Text, TopAppBar } from '@expo/ui/jetpack-compose'
import { useRouter } from 'expo-router'
import { View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useCadenceColors } from '../components/ui/useCadenceColors'

export function TabHeader({ title }: { title: string }) {
  const router = useRouter()
  const { top, left, right } = useSafeAreaInsets()
  const colors = useCadenceColors()

  return (
    <View
      className="bg-background"
      style={{ paddingTop: top, paddingLeft: left, paddingRight: right }}
    >
      <Host matchContents={{ vertical: true }} ignoreSafeAreaKeyboardInsets>
        <TopAppBar
          windowInsets={{}}
          colors={{
            containerColor: colors.background,
            titleContentColor: colors.foreground,
            actionIconContentColor: colors.foreground,
          }}
        >
          <TopAppBar.Title>
            <Text style={{ typography: 'titleLarge' }} maxLines={1} overflow="ellipsis">
              {title}
            </Text>
          </TopAppBar.Title>
          <TopAppBar.Actions>
            <IconButton onClick={() => router.push('/settings')}>
              <Icon
                source={require('../assets/icons/navigation/settings.xml')}
                contentDescription="Settings"
                size={22}
              />
            </IconButton>
          </TopAppBar.Actions>
        </TopAppBar>
      </Host>
    </View>
  )
}
