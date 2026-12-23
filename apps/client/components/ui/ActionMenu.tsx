import type { ViewInstance } from 'react-native'
import { useRef, useState } from 'react'
import { Pressable, View } from 'react-native'
import { ChevronDown, MoreHorizontal } from './icons'
import { UiText } from './Controls'
import { CadenceOverlay } from './CadenceOverlay'

type MenuAction = {
  label: string
  onPress: () => void
  disabled?: boolean
  destructive?: boolean
}

export function ActionMenu({
  label,
  actions,
  primaryAction,
  trigger,
  compact = false,
  disabled = false,
  onOpen,
}: {
  label: string
  actions: MenuAction[]
  compact?: boolean
  trigger?: React.ReactNode
  primaryAction?: MenuAction & { accessibilityLabel: string }
  disabled?: boolean
  onOpen?: () => void
}) {
  const [open, setOpen] = useState(false)
  const triggerRef = useRef<ViewInstance>(null)
  const pendingAction = useRef<(() => void) | null>(null)
  const openMenu = () => {
    onOpen?.()
    setOpen(true)
  }

  return (
    <>
      {primaryAction ? (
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
          <Pressable
            ref={triggerRef}
            accessibilityRole="button"
            accessibilityLabel={label}
            accessibilityState={{ expanded: open, disabled }}
            disabled={disabled}
            className={
              compact
                ? 'size-touch items-center justify-center rounded-control active:bg-raised focus:bg-raised'
                : 'w-touch items-center justify-center border-l border-accent active:bg-raised focus:bg-raised'
            }
            onPress={openMenu}
          >
            <ChevronDown size={16} />
          </Pressable>
        </View>
      ) : (
        <Pressable
          ref={triggerRef}
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityState={{ expanded: open, disabled }}
          disabled={disabled}
          className="size-touch items-center justify-center rounded-control active:bg-raised"
          onPress={openMenu}
        >
          {trigger ?? <MoreHorizontal size={20} />}
        </Pressable>
      )}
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
