import type { ScrollViewInstance } from 'react-native'
import { useTabContentInset } from '../../navigation/TabContentInset'
import { useCallback, useRef } from 'react'
import { ScrollView, View } from 'react-native'
import { Link, useFocusEffect } from 'expo-router'
import * as icons from '../../components/ui/icons'
import { useSettingsMenu } from '../../components/settings/useSettingsMenu'
import { Button, SettingsGroup, SettingsRow, UiText } from '../../components/ui/Controls'
import { useCadenceColors } from '../../components/ui/useCadenceColors'

function SettingValue({ value }: { value?: string | null }) {
  const colors = useCadenceColors()
  return (
    <View className="max-w-[40%] flex-row items-center gap-2">
      {value && (
        <UiText textRole="caption" className="shrink">
          {value}
        </UiText>
      )}
      <icons.ChevronRight size={15} color={colors.muted} aria-hidden />
    </View>
  )
}

export default function SettingsMenuScreen() {
  const bottomInset = useTabContentInset()
  const scrollViewRef = useRef<ScrollViewInstance>(null)
  const colors = useCadenceColors()
  const { account, profileRoute, groups, confirmSignOut, version } = useSettingsMenu()

  useFocusEffect(
    useCallback(() => {
      scrollViewRef.current?.scrollTo({ y: 0, animated: false })
    }, [])
  )

  return (
    <View className="flex-1 bg-background">
      <ScrollView
        ref={scrollViewRef}
        className="flex-1"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: bottomInset }}
      >
        <View className="w-full max-w-[720px] self-center gap-4 px-page py-2">
          <Link href={profileRoute} asChild>
            <SettingsRow
              title={account.name}
              description={account.email || undefined}
              accessibilityLabel={account.accessibilityLabel}
              icon={<icons.UserRound size={18} color={colors.foreground} />}
              trailing={<SettingValue />}
            />
          </Link>

          {groups.map(({ title, items }) => (
            <SettingsGroup key={title} title={title}>
              {items.map((item) => {
                const Icon = icons[item.icon]
                return (
                  <Link key={item.title} href={item.href} asChild>
                    <SettingsRow
                      title={item.title}
                      icon={<Icon size={18} color={colors.foreground} />}
                      trailing={<SettingValue value={item.value} />}
                    />
                  </Link>
                )
              })}
            </SettingsGroup>
          ))}

          {account.signOutAction && (
            <Button variant="ghost" className="self-start" onPress={confirmSignOut}>
              <View className="flex-row items-center gap-compact">
                <icons.LogOut size={20} color={colors.muted} />
                <UiText textRole="bodyMuted">{account.signOutAction.label}</UiText>
              </View>
            </Button>
          )}
          <UiText textRole="caption">Active · Version {version}</UiText>
        </View>
      </ScrollView>
    </View>
  )
}
