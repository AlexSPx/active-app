import { Platform } from 'react-native'
import { useTabHeaderOptions } from '../../../navigation/useTabHeaderOptions'
import { Stack } from 'expo-router'
import { useResolveClassNames } from 'uniwind'
import { useCadenceColors } from '../../../components/ui/useCadenceColors'
import { BackHeaderButton } from '../../../navigation/BackHeaderButton'
import { TabHeader } from '../../../navigation/TabHeader'

export const unstable_settings = Platform.OS === 'ios' ? { anchor: 'index' } : undefined

export default function HistoryStackLayout() {
  const options = useTabHeaderOptions()
  const colors = useCadenceColors()
  const titleStyles = useResolveClassNames('text-header font-dm-semibold')
  if (Platform.OS === 'ios') {
    return (
      <Stack>
        <Stack.Screen name="index" options={{ ...options, title: 'History' }} />
        <Stack.Screen
          name="record/[id]"
          options={{
            title: 'Session record',
            headerBackTitle: 'History',
            headerTintColor: colors.accent,
            headerTitleStyle: { color: colors.foreground },
            contentStyle: { backgroundColor: colors.background },
          }}
        />
      </Stack>
    )
  }
  return (
    <Stack
      screenOptions={{
        headerShadowVisible: false,
        headerShown: true,
        headerTitleAlign: 'left',
        headerStyle: { backgroundColor: colors.background },
        headerTintColor: colors.accent,
        headerTitleStyle: {
          ...titleStyles,
          color: colors.foreground,
        },
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      <Stack.Screen
        name="index"
        options={{ title: 'History', header: () => <TabHeader title="History" /> }}
      />
      <Stack.Screen
        name="record/[id]"
        options={{
          title: 'Session record',
          headerBackTitle: 'History',
          headerBackVisible: false,
          headerLeft: () => (
            <BackHeaderButton label="History" showLabel={false} fallback="/(tabs)/(history)" />
          ),
        }}
      />
    </Stack>
  )
}
