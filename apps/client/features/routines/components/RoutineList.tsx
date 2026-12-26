import { useTabContentInset } from '../../../navigation/TabContentInset'
import { FlashList } from '@shopify/flash-list'
import { memo } from 'react'
import { View } from 'react-native'
import { Button, UiText } from '../../../components/ui/Controls'
import { CalendarDays } from '../../../components/ui/icons'
import { useCadenceColors } from '../../../components/ui/useCadenceColors'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import type { Routine } from '../../../types/routine'
import type { ActiveRoutineScheduleItem } from '../hooks/useRoutineLibrary'
import { RoutineCard } from './RoutineCard'

export interface RoutineListProps {
  routines: Routine[]
  hasWorkouts?: boolean
  activeRoutineId?: string | null
  activeRoutineSchedule?: {
    items: ActiveRoutineScheduleItem[]
    completedCount: number
    totalCount: number
  }
  onActivate: (routineId: string) => void
  onEditRoutine?: (routine: Routine) => void
  onDeleteRoutine?: (routineId: string) => void
  onPressRoutine?: (routine: Routine) => void
  onOpenWorkout?: (workoutId: string) => void
  onCreateRoutine?: () => void
  onCreateWorkout?: () => void
  listHeader?: React.ReactElement
  refreshing?: boolean
  onRefresh?: () => void
  onStartFromToday?: (routineId: string) => void
  disableActions?: boolean
}

export const RoutineList = memo(function RoutineList({
  routines,
  hasWorkouts = true,
  activeRoutineId,
  activeRoutineSchedule,
  onActivate,
  onEditRoutine,
  onDeleteRoutine,
  onPressRoutine,
  onOpenWorkout,
  onCreateRoutine,
  onCreateWorkout,
  onStartFromToday,
  listHeader,
  refreshing,
  onRefresh,
  disableActions,
}: RoutineListProps) {
  const insets = useSafeAreaInsets()
  const bottomInset = useTabContentInset()
  const colors = useCadenceColors()
  const activeRoutine = routines.find((routine) => routine.id === activeRoutineId) ?? null
  const otherRoutines = routines.filter((routine) => routine.id !== activeRoutineId)

  const renderRoutine = ({ item: routine }: { item: Routine }) => {
    return (
      <RoutineCard
        routine={routine}
        isActive={false}
        onActivate={onActivate}
        onEdit={onEditRoutine}
        onDelete={onDeleteRoutine}
        onPress={onPressRoutine}
        onStartFromToday={onStartFromToday}
        disabled={!!disableActions}
      />
    )
  }

  const header = (
    <View>
      {listHeader}
      {activeRoutine && (
        <View className="mt-1">
          <RoutineCard
            routine={activeRoutine}
            isActive
            scheduleItems={activeRoutineSchedule?.items}
            completedCount={activeRoutineSchedule?.completedCount}
            totalCount={activeRoutineSchedule?.totalCount}
            onActivate={onActivate}
            onEdit={onEditRoutine}
            onDelete={onDeleteRoutine}
            onPress={onPressRoutine}
            onOpenWorkout={onOpenWorkout}
            onStartFromToday={onStartFromToday}
            disabled={!!disableActions}
          />
          {otherRoutines.length > 0 && (
            <UiText textRole="captionEmphasis" accessibilityRole="header" className="mb-1 mt-4">
              Other routines
            </UiText>
          )}
        </View>
      )}
    </View>
  )

  return (
    <View className="w-full max-w-3xl flex-1 self-center">
      <FlashList
        contentInsetAdjustmentBehavior="automatic"
        data={otherRoutines}
        renderItem={renderRoutine}
        keyExtractor={(item) => item.id}
        style={{ flex: 1 }}
        contentContainerStyle={{
          paddingBottom: 24 + insets.bottom + bottomInset,
          paddingHorizontal: 16,
        }}
        ListHeaderComponent={header}
        refreshing={refreshing}
        onRefresh={onRefresh}
        ListEmptyComponent={
          activeRoutine ? null : (
            <View className="mt-1 gap-3">
              <View className="flex-row items-center gap-3 border-t border-divider py-[14px]">
                <View className="size-[34px] items-center justify-center rounded-[12px] bg-secondary-container">
                  <CalendarDays size={18} color={colors.onSecondaryContainer} aria-hidden />
                </View>
                <View className="min-w-0 flex-1">
                  <UiText textRole="bodyEmphasis">No routines yet</UiText>
                  <UiText textRole="caption">Group your workouts into a weekly goal.</UiText>
                </View>
              </View>
              {hasWorkouts
                ? onCreateRoutine && (
                    <Button
                      shape="pill"
                      onPress={onCreateRoutine}
                      className="min-h-9 self-start px-[14px]"
                    >
                      <UiText textRole="buttonOnAccent">Create routine</UiText>
                    </Button>
                  )
                : onCreateWorkout && (
                    <Button
                      shape="pill"
                      onPress={onCreateWorkout}
                      className="min-h-9 self-start px-[14px]"
                    >
                      <UiText textRole="buttonOnAccent">Create workout</UiText>
                    </Button>
                  )}
            </View>
          )
        }
        showsVerticalScrollIndicator={false}
      />
    </View>
  )
})
