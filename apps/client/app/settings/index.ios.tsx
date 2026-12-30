import { Button, HStack, Image, Label, Section, Spacer, Text, VStack } from '@expo/ui/swift-ui'
import { accessibilityLabel, font, foregroundStyle } from '@expo/ui/swift-ui/modifiers'
import { useRouter } from 'expo-router'
import { SettingsForm } from '../../components/settings/SettingsForm.ios'
import { useSettingsMenu } from '../../components/settings/useSettingsMenu'
import { useCadenceColors } from '../../components/ui/useCadenceColors'

export default function SettingsMenuScreen() {
  const { account, profileRoute, groups, confirmSignOut, version } = useSettingsMenu()
  const router = useRouter()
  const colors = useCadenceColors()
  const chevron = <Image systemName="chevron.right" size={13} color={colors.muted} />
  return (
    <SettingsForm title="Settings">
      <Section>
        <Button
          onPress={() => router.push(profileRoute)}
          modifiers={[
            accessibilityLabel(
              [account.accessibilityLabel, account.name, account.email].filter(Boolean).join(', ')
            ),
          ]}
        >
          <HStack spacing={12}>
            <Image systemName="person.crop.circle" size={36} color={colors.accent} />
            <VStack alignment="leading">
              <Text
                modifiers={[font({ textStyle: 'headline' }), foregroundStyle(colors.foreground)]}
              >
                {account.name}
              </Text>
              {account.email && (
                <Text
                  modifiers={[font({ textStyle: 'subheadline' }), foregroundStyle(colors.muted)]}
                >
                  {account.email}
                </Text>
              )}
            </VStack>
            <Spacer />
            {chevron}
          </HStack>
        </Button>
      </Section>
      {groups.map(({ title, items }) => (
        <Section key={title} title={title}>
          {items.map((item) => (
            <Button key={item.title} onPress={() => router.push(item.href)}>
              <HStack spacing={10}>
                <Label
                  systemImage={item.symbol}
                  title={item.title}
                  modifiers={[foregroundStyle(colors.foreground)]}
                />
                <Spacer />
                {item.value && (
                  <Text modifiers={[foregroundStyle(colors.muted)]}>{item.value}</Text>
                )}
                {chevron}
              </HStack>
            </Button>
          ))}
        </Section>
      ))}
      <Section footer={<Text>{`Active · Version ${version}`}</Text>}>
        {account.signOutAction && (
          <Button role="destructive" label={account.signOutAction.label} onPress={confirmSignOut} />
        )}
      </Section>
    </SettingsForm>
  )
}
