import { useMemo, useState } from 'react'
import { useRouter } from 'expo-router'
import { View } from 'react-native'
import { Button, UiText } from '../../../components/ui/Controls'
import { Activity, Plus } from '../../../components/ui/icons'
import { useCadenceColors } from '../../../components/ui/useCadenceColors'
import { ProgressionWidget } from '../../../components/ProgressionWidget'
import { WidgetManager } from '../../../components/WidgetManager'
import { useWidgetStore } from '../../../stores/widgetStore'

export function TrainingWidgets() {
  const router = useRouter()
  const colors = useCadenceColors()
  const widgets = useWidgetStore((state) => state.widgets)
  const removeWidget = useWidgetStore((state) => state.removeWidget)
  const sortedWidgets = useMemo(
    () => [...widgets].sort((a, b) => a.position - b.position),
    [widgets]
  )
  const [widgetMode, setWidgetMode] = useState<'add' | 'manage' | null>(null)

  return (
    <>
      <View className="gap-[6px]">
        <View className="flex-row items-center justify-between gap-field">
          <UiText textRole="rowTitle" accessibilityRole="header">
            Progress
          </UiText>
          <Button
            variant="ghost"
            density="compact"
            className="flex-row gap-compact"
            accessibilityLabel="Add progress widget"
            onPress={() => setWidgetMode('add')}
          >
            <Plus size={16} color={colors.accent} aria-hidden />
            <UiText textRole="captionEmphasis">Add</UiText>
          </Button>
        </View>

        {sortedWidgets.length > 0 ? (
          <View className="gap-field">
            {sortedWidgets.map((widget) => (
              <ProgressionWidget
                key={widget.id}
                config={widget}
                compactHome
                onOpen={() => router.push({ pathname: '/progress', params: { id: widget.id } })}
                onManage={() => setWidgetMode('manage')}
                onRemove={() => removeWidget(widget.id)}
              />
            ))}
          </View>
        ) : (
          <View className="flex-row items-center gap-3 border-t border-divider py-[14px]">
            <View className="size-[34px] items-center justify-center rounded-[12px] bg-secondary-container">
              <Activity size={18} color={colors.onSecondaryContainer} aria-hidden />
            </View>
            <View className="min-w-0 flex-1">
              <UiText textRole="bodyEmphasis">No progress yet</UiText>
              <UiText textRole="caption">
                Finish a workout to see your exercise history here.
              </UiText>
            </View>
          </View>
        )}
      </View>

      {widgetMode !== null && (
        <WidgetManager
          isVisible
          mode={widgetMode}
          onModeChange={setWidgetMode}
          onClose={() => setWidgetMode(null)}
        />
      )}
    </>
  )
}
