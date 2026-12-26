import { Stack } from 'expo-router'
import { useTabContentInset } from '../../navigation/TabContentInset'
import type { ReactNode } from 'react'
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native'
import { useHeaderHeight } from 'expo-router/react-navigation'
import { UiText } from '../ui/Controls'

export function SettingsPage({
  title,
  description,
  children,
  footer,
  className = '',
}: {
  title: string
  description?: string
  children: ReactNode
  footer?: ReactNode
  className?: string
}) {
  const bottomInset = useTabContentInset()
  const headerHeight = useHeaderHeight()
  return (
    <KeyboardAvoidingView
      className="flex-1 bg-background"
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={headerHeight}
    >
      <Stack.Screen options={{ title }} />
      <ScrollView
        className="flex-1"
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: footer ? 0 : bottomInset }}
      >
        <View className={`w-full max-w-[720px] self-center gap-4 px-page py-2 ${className}`}>
          {description && <UiText textRole="bodyMuted">{description}</UiText>}
          {children}
        </View>
      </ScrollView>
      {footer && (
        <View
          className="gap-field border-t border-divider px-page py-2"
          style={{ marginBottom: bottomInset }}
        >
          {footer}
        </View>
      )}
    </KeyboardAvoidingView>
  )
}
