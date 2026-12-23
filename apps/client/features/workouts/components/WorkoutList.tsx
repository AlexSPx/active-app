import { useTabContentInset } from '../../../navigation/TabContentInset'
import { FlashList, type FlashListRef } from '@shopify/flash-list'
import { memo, useEffect, useRef } from 'react'
import type { ApiWorkout } from '../../../types/api'
import { WorkoutCard } from './WorkoutCard'
import { View } from 'react-native'
import { Button, UiText } from '../../../components/ui/Controls'
import { Dumbbell, Plus } from '../../../components/ui/icons'
import { useCadenceColors } from '../../../components/ui/useCadenceColors'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

export interface WorkoutListProps {
  workouts: ApiWorkout[]
  onStartWorkout: (workout: ApiWorkout) => void
  isWorkoutRunning: boolean
  runningWorkoutId?: string
  onResume?: () => void
  onEditWorkout?: (workout: ApiWorkout) => void
  onDeleteWorkout?: (workoutId: string) => void
  onWorkoutPress?: (workout: ApiWorkout) => void
  onCreateWorkout?: () => void
  listHeader?: React.ReactElement
  refreshing?: boolean
  onRefresh?: () => void
  focusId?: string
}

function WorkoutListSeparator() {
  return <View className="border-b border-divider" />
}

export const WorkoutList = memo(function WorkoutList({
  workouts,
  onStartWorkout,
  isWorkoutRunning,
  runningWorkoutId,
  onResume,
  onEditWorkout,
  onDeleteWorkout,
  onWorkoutPress,
  onCreateWorkout,
  listHeader,
  refreshing,
  onRefresh,
  focusId,
}: WorkoutListProps) {
  const listRef = useRef<FlashListRef<ApiWorkout>>(null)
  const insets = useSafeAreaInsets()
  const bottomInset = useTabContentInset()
  const colors = useCadenceColors()

  useEffect(() => {
    if (!focusId || !workouts?.length) return
    const index = workouts.findIndex((w) => w.id === focusId)
    if (index >= 0) {
      const t = setTimeout(() => {
        try {
          listRef.current?.scrollToIndex({ index, animated: true, viewPosition: 0.5 })
        } catch {}
      }, 50)
      return () => clearTimeout(t)
    }
  }, [focusId, workouts])
  const renderWorkout = ({ item: workout, index }: { item: ApiWorkout; index: number }) => {
    return (
      <WorkoutCard
        workout={workout}
        index={index}
        onStartWorkout={() => onStartWorkout(workout)}
        isWorkoutRunning={isWorkoutRunning}
        onResume={runningWorkoutId === workout.id ? onResume : undefined}
        onEdit={onEditWorkout ? () => onEditWorkout(workout) : undefined}
        onDelete={onDeleteWorkout ? () => onDeleteWorkout(workout.id) : undefined}
        onPress={onWorkoutPress}
      />
    )
  }

  return (
    <View className="w-full max-w-3xl flex-1 self-center">
      <FlashList
        ref={listRef}
        data={workouts}
        renderItem={renderWorkout}
        keyExtractor={(item) => item.id}
        style={{ flex: 1 }}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{
          paddingBottom: 24 + insets.bottom + bottomInset,
          paddingHorizontal: 16,
        }}
        ListHeaderComponent={listHeader}
        refreshing={refreshing}
        onRefresh={onRefresh}
        ListEmptyComponent={
          <View className="mt-1 gap-3">
            <View className="flex-row items-center gap-3 border-t border-divider py-[14px]">
              <View className="size-[34px] items-center justify-center rounded-[12px] bg-secondary-container">
                <Dumbbell size={18} color={colors.onSecondaryContainer} aria-hidden />
              </View>
              <View className="min-w-0 flex-1">
                <UiText textRole="bodyEmphasis">Create your first workout</UiText>
                <UiText textRole="caption">Choose exercises and set your targets.</UiText>
              </View>
            </View>
            {onCreateWorkout && (
              <Button
                shape="pill"
                onPress={onCreateWorkout}
                className="min-h-9 flex-row gap-[6px] self-start px-[14px]"
              >
                <Plus size={16} color={colors.onAccent} aria-hidden />
                <UiText textRole="buttonOnAccent">Create workout</UiText>
              </Button>
            )}
          </View>
        }
        ItemSeparatorComponent={WorkoutListSeparator}
        showsVerticalScrollIndicator={false}
      />
    </View>
  )
})
