import { Button } from '@expo/ui/swift-ui'
import { disabled } from '@expo/ui/swift-ui/modifiers'
import type { MenuAction } from './ActionMenu'

export function MenuItems({ actions }: { actions: MenuAction[] }) {
  return actions.map((action) => (
    <Button
      key={action.label}
      label={action.label}
      role={action.destructive ? 'destructive' : 'default'}
      modifiers={[disabled(!!action.disabled)]}
      onPress={action.disabled ? undefined : action.onPress}
    />
  ))
}
