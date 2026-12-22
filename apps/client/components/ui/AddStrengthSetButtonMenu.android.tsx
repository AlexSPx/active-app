import { useState, type ComponentProps } from 'react'
import { Keyboard, Pressable, View } from 'react-native'
import { DropdownMenu, DropdownMenuItem, Host, RNHostView, Text } from '@expo/ui/jetpack-compose'
import { size } from '@expo/ui/jetpack-compose/modifiers'
import { ActionMenu } from './ActionMenu'
import { UiText } from './Controls'
import { ChevronDown } from './icons'
import { useCadenceColors } from './useCadenceColors'

export function AddStrengthSetButtonMenu(props: ComponentProps<typeof ActionMenu>) {
  const { primaryAction, actions, label, compact } = props
  const [expanded, setExpanded] = useState(false)
  const colors = useCadenceColors()
  if (!primaryAction || !compact) return <ActionMenu {...props} />

  return (
    <View className="self-start flex-row items-center gap-[2px]">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={primaryAction.accessibilityLabel}
        onPress={primaryAction.onPress}
        className="min-h-[48px] justify-center"
      >
        <View className="min-h-9 justify-center rounded-l-full rounded-r-md bg-secondary-container px-field">
          <UiText textRole="captionOnSecondary">{primaryAction.label}</UiText>
        </View>
      </Pressable>
      <Host style={{ width: 48, height: 48 }} ignoreSafeAreaKeyboardInsets>
        <DropdownMenu
          expanded={expanded}
          onDismissRequest={() => setExpanded(false)}
          color={colors.background}
        >
          <DropdownMenu.Trigger>
            <RNHostView modifiers={[size(48, 48)]}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={label}
                accessibilityState={{ expanded }}
                className="size-[48px] justify-center"
                onPress={() => {
                  Keyboard.dismiss()
                  setExpanded(true)
                }}
              >
                <View className="h-9 items-center justify-center rounded-l-md rounded-r-full bg-secondary-container">
                  <ChevronDown size={18} color={colors.onSecondaryContainer} aria-hidden />
                </View>
              </Pressable>
            </RNHostView>
          </DropdownMenu.Trigger>
          <DropdownMenu.Items>
            {actions.map((action) => (
              <DropdownMenuItem
                key={action.label}
                onClick={() => {
                  setExpanded(false)
                  action.onPress()
                }}
              >
                <DropdownMenuItem.Text>
                  <Text color={colors.foreground}>{action.label}</Text>
                </DropdownMenuItem.Text>
              </DropdownMenuItem>
            ))}
          </DropdownMenu.Items>
        </DropdownMenu>
      </Host>
    </View>
  )
}
