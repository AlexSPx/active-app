import { ThemedHost } from '../../../components/ui/ThemedHost.ios'
import { BottomSheet, Group, RNHostView } from '@expo/ui/swift-ui'
import { presentationDetents, presentationDragIndicator } from '@expo/ui/swift-ui/modifiers'
import type { ComponentProps } from 'react'
import { View } from 'react-native'
import type { CadenceOverlay } from '../../../components/ui/CadenceOverlay'
import { Button, UiText } from '../../../components/ui/Controls'

export function RoutineSheet({
  open,
  onOpenChange,
  onClosed,
  title,
  children,
  snapPoints,
}: Pick<
  ComponentProps<typeof CadenceOverlay>,
  'open' | 'onOpenChange' | 'onClosed' | 'title' | 'children' | 'snapPoints'
>) {
  const compact = !snapPoints?.length
  return (
    <ThemedHost style={{ position: 'absolute' }}>
      <BottomSheet
        isPresented={open}
        onIsPresentedChange={(next) => {
          if (next !== open) onOpenChange(next)
        }}
        onDismiss={onClosed}
        fitToContents={compact}
      >
        <Group
          modifiers={[
            presentationDragIndicator('visible'),
            ...(!compact
              ? [presentationDetents([{ fraction: snapPoints[0] / 100 }, 'large'])]
              : []),
          ]}
        >
          <RNHostView matchContents={compact ? { vertical: true } : false}>
            <View className={`gap-field px-page pb-page pt-section ${compact ? '' : 'flex-1'}`}>
              <View className="flex-row items-center justify-between gap-field">
                <UiText accessibilityRole="header" textRole="cardTitle" className="flex-1">
                  {title}
                </UiText>
                <Button density="compact" variant="ghost" onPress={() => onOpenChange(false)}>
                  Cancel
                </Button>
              </View>
              {children}
            </View>
          </RNHostView>
        </Group>
      </BottomSheet>
    </ThemedHost>
  )
}
