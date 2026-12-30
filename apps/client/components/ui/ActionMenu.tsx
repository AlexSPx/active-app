import { Pressable, View } from 'react-native'
import { ChevronDown, MoreHorizontal } from './icons'
import { UiText } from './Controls'
import { MenuTrigger } from './MenuTrigger'

export type MenuAction = {
  label: string
  onPress: () => void
  disabled?: boolean
  destructive?: boolean
}

export type ActionMenuProps = {
  label: string
  actions: MenuAction[]
  compact?: boolean
  trigger?: React.ReactNode
  primaryAction?: MenuAction & { accessibilityLabel: string }
  disabled?: boolean
  onOpen?: () => void
}

export function ActionMenu(props: ActionMenuProps) {
  const { primaryAction, compact, disabled, trigger } = props
  const menu = (
    <MenuTrigger {...props}>
      {primaryAction ? <ChevronDown size={16} /> : (trigger ?? <MoreHorizontal size={20} />)}
    </MenuTrigger>
  )
  if (!primaryAction) return menu
  return (
    <View
      className={
        compact
          ? 'self-start flex-row items-center'
          : 'w-full flex-row overflow-hidden rounded-button border border-accent'
      }
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={primaryAction.accessibilityLabel}
        disabled={disabled || primaryAction.disabled}
        className={
          compact
            ? 'min-h-touch justify-center rounded-control pl-2 active:bg-raised focus:bg-raised'
            : 'min-h-10 flex-1 items-center justify-center active:bg-raised focus:bg-raised'
        }
        onPress={primaryAction.onPress}
      >
        <UiText textRole={compact ? 'captionEmphasis' : 'bodyEmphasis'}>
          {primaryAction.label}
        </UiText>
      </Pressable>
      {menu}
    </View>
  )
}
