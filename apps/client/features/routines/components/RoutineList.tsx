import { useTabContentInset } from '../../../navigation/TabContentInset'
import { FlashList } from '@shopify/flash-list'
import { memo } from 'react'
import { View } from 'react-native'
import { UiText } from '../../../components/ui/Controls'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import type { Routine } from '../../../types/routine'
import { RoutineCard } from './RoutineCard'
export interface RoutineListProps {
  routines: Routine[]
  activeRoutineId?: string | null
  onActivate: (routineId: string) => void
  onEditRoutine?: (routine: Routine) => void
  onDeleteRoutine?: (routineId: string) => void
  onPressRoutine?: (routine: Routine) => void
  listHeader?: React.ReactElement
  refreshing?: boolean
  onRefresh?: () => void
  onStartFromToday?: (routineId: string) => void
  disableActions?: boolean
}

function RoutineListSeparator() {
  return <View className="h-1" />
}

export const RoutineList = memo(function RoutineList({
  routines,
  activeRoutineId,
  onActivate,
  onEditRoutine,
  onDeleteRoutine,
  onPressRoutine,
  onStartFromToday,
  listHeader,
  refreshing,
  onRefresh,
  disableActions,
}: RoutineListProps) {
  const insets = useSafeAreaInsets()
  const bottomInset = useTabContentInset()
  const renderRoutine = ({ item: routine }: { item: Routine }) => {
    return (
      <RoutineCard
        routine={routine}
        isActive={routine.id === activeRoutineId}
        onActivate={onActivate}
        onEdit={onEditRoutine}
        onDelete={onDeleteRoutine}
        onPress={onPressRoutine}
        onStartFromToday={onStartFromToday}
        disabled={!!disableActions}
      />
    )
  }

  return (
    <View className="w-full max-w-3xl flex-1 self-center">
      <FlashList
        contentInsetAdjustmentBehavior="automatic"
        data={[...routines].sort(
          (a, b) => Number(b.id === activeRoutineId) - Number(a.id === activeRoutineId)
        )}
        renderItem={renderRoutine}
        keyExtractor={(item) => item.id}
        style={{ flex: 1 }}
        contentContainerStyle={{
          paddingBottom: 24 + insets.bottom + bottomInset,
          paddingHorizontal: 20,
        }}
        ListHeaderComponent={listHeader}
        refreshing={refreshing}
        onRefresh={onRefresh}
        ListEmptyComponent={
          <View className="mt-field gap-field border-t border-divider py-section">
            <UiText textRole="cardTitle">Find your rhythm.</UiText>
            <UiText textRole="caption">Bring your workouts together into a routine.</UiText>
          </View>
        }
        ItemSeparatorComponent={RoutineListSeparator}
        showsVerticalScrollIndicator={false}
      />
    </View>
  )
})
