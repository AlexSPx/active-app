import { ThemedHost } from '../ui/ThemedHost.ios'
import { Form } from '@expo/ui/swift-ui'
import { scrollContentBackground } from '@expo/ui/swift-ui/modifiers'
import { Stack } from 'expo-router'
import type { ReactNode } from 'react'
import { useCadenceColors } from '../ui/useCadenceColors'

export function SettingsForm({ title, children }: { title: string; children: ReactNode }) {
  const colors = useCadenceColors()
  return (
    <>
      <Stack.Screen options={{ title }} />
      <ThemedHost style={{ flex: 1, backgroundColor: colors.background }} seedColor={colors.accent}>
        <Form modifiers={[scrollContentBackground('hidden')]}>{children}</Form>
      </ThemedHost>
    </>
  )
}
