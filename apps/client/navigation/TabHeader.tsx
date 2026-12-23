import { Link } from 'expo-router'
import { Pressable, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Settings } from '../components/ui/icons'
import { useCadenceColors } from '../components/ui/useCadenceColors'

export function TabHeader({ title }: { title: string }) {
  const { top } = useSafeAreaInsets()
  const colors = useCadenceColors()

  return (
    <View className="bg-background" style={{ paddingTop: top }}>
      <View className="min-h-[53px] flex-row items-center justify-between gap-field pl-4 pr-2">
        <Text
          accessibilityRole="header"
          className="flex-1 text-[23px] tracking-[-0.7px] leading-[28px] font-dm-semibold text-foreground"
        >
          {title}
        </Text>
        <Link href="/settings" asChild>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Settings"
            accessibilityHint="Open your profile and app settings"
            className="h-action w-action items-center justify-center rounded-full active:bg-raised focus:border-2 focus:border-accent"
          >
            <Settings size={22} color={colors.foreground} aria-hidden />
          </Pressable>
        </Link>
      </View>
    </View>
  )
}
