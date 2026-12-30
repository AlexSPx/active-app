import type { ViewInstance } from 'react-native'
import { useRef, useState } from 'react'
import { Pressable, View } from 'react-native'
import type { ActionMenuProps } from './ActionMenu'
import { UiText } from './Controls'
import { CadenceOverlay } from './CadenceOverlay'

export function MenuTrigger({
  label,
  actions,
  disabled = false,
  onOpen,
  compact,
  primaryAction,
  children,
}: ActionMenuProps & { children: React.ReactNode }) {
  const [open, setOpen] = useState(false)
  const triggerRef = useRef<ViewInstance>(null)
  const pendingAction = useRef<(() => void) | null>(null)
  const openMenu = () => {
    onOpen?.()
    setOpen(true)
  }

  return (
    <>
      <Pressable
        ref={triggerRef}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ expanded: open, disabled }}
        disabled={disabled}
        className={
          !primaryAction
            ? 'size-touch items-center justify-center rounded-control active:bg-raised'
            : compact
              ? 'size-touch items-center justify-center rounded-control active:bg-raised focus:bg-raised'
              : 'w-touch items-center justify-center border-l border-accent active:bg-raised focus:bg-raised'
        }
        onPress={openMenu}
      >
        {children}
      </Pressable>
      <CadenceOverlay
        open={open}
        onOpenChange={setOpen}
        title={label}
        returnFocusRef={triggerRef}
        onClosed={() => {
          const action = pendingAction.current
          pendingAction.current = null
          action?.()
        }}
      >
        <View className="gap-compact">
          {actions.map((action) => (
            <Pressable
              key={action.label}
              accessibilityRole="button"
              accessibilityLabel={action.label}
              accessibilityState={{ disabled: !!action.disabled }}
              disabled={action.disabled}
              className={`min-h-action justify-center rounded-control px-field active:bg-raised ${action.disabled ? 'opacity-50' : ''}`}
              onPress={() => {
                pendingAction.current = action.onPress
                setOpen(false)
              }}
            >
              <UiText textRole={action.destructive ? 'captionDestructive' : 'body'}>
                {action.label}
              </UiText>
            </Pressable>
          ))}
        </View>
      </CadenceOverlay>
    </>
  )
}
