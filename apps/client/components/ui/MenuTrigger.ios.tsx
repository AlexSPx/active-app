import { ThemedHost } from './ThemedHost.ios'
import { Menu, RNHostView } from '@expo/ui/swift-ui'
import { accessibilityLabel, disabled } from '@expo/ui/swift-ui/modifiers'
import { View } from 'react-native'
import type { ActionMenuProps } from './ActionMenu'
import { MenuItems } from './MenuItems.ios'

export function MenuTrigger({
  label,
  actions,
  disabled: inactive = false,
  onOpen,
  compact,
  primaryAction,
  children,
}: ActionMenuProps & { children: React.ReactNode }) {
  return (
    <View
      className={primaryAction && !compact ? 'justify-center border-l border-accent' : undefined}
      onTouchEnd={inactive ? undefined : onOpen}
    >
      <ThemedHost style={{ width: 44, height: 44 }} alignment="center">
        <Menu
          modifiers={[accessibilityLabel(label), disabled(inactive)]}
          label={
            <RNHostView matchContents>
              <View pointerEvents="none" className="size-touch items-center justify-center">
                {children}
              </View>
            </RNHostView>
          }
        >
          <MenuItems actions={actions} />
        </Menu>
      </ThemedHost>
    </View>
  )
}
