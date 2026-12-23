import { Pressable, View } from 'react-native'
import { ActionMenu } from '../../../components/ui/ActionMenu'
import { UiText } from '../../../components/ui/Controls'
import { TrainingBadge } from '../../../components/ui/TrainingBadge'
import { CalendarCheck, Check, ChevronRight } from '../../../components/ui/icons'
import { useCadenceColors } from '../../../components/ui/useCadenceColors'
import type { Routine } from '../../../types/routine'
import type { ActiveRoutineScheduleItem } from '../hooks/useRoutineLibrary'
import { haptics } from '../../../utils/haptics'

export interface RoutineCardProps {
  routine: Routine
  isActive?: boolean
  scheduleItems?: ActiveRoutineScheduleItem[]
  completedCount?: number
  totalCount?: number
  onActivate?: (routineId: string) => void
  onEdit?: (routine: Routine) => void
  onDelete?: (routineId: string) => void
  onStartFromToday?: (routineId: string) => void
  onPress?: (routine: Routine) => void
  onOpenWorkout?: (workoutId: string) => void
  disabled?: boolean
}

export function RoutineCard({
  routine,
  isActive = false,
  scheduleItems = [],
  completedCount = 0,
  totalCount,
  onActivate,
  onEdit,
  onDelete,
  onStartFromToday,
  onPress,
  onOpenWorkout,
  disabled = false,
}: RoutineCardProps) {
  const colors = useCadenceColors()
  const weekly = routine.routineType === 'WEEKLY_COMPLETION'
  const days = [...routine.pattern].sort((a, b) => a.dayIndex - b.dayIndex)
  const training = days.filter((day) => day.dayType === 'WORKOUT')
  const activate = () => {
    if (!disabled && !isActive) {
      haptics.medium()
      onActivate?.(routine.id)
    }
  }
  const summary = weekly
    ? `Weekly goal · ${training.length} ${training.length === 1 ? 'workout' : 'workouts'}`
    : `Repeating cycle · ${days.length} ${days.length === 1 ? 'day' : 'days'}`

  const actions = [
    ...(onEdit ? [{ label: 'Edit', onPress: () => onEdit(routine), disabled }] : []),
    ...(onStartFromToday
      ? [{ label: 'Start today', onPress: () => onStartFromToday(routine.id), disabled }]
      : []),
    ...(onActivate && !isActive ? [{ label: 'Set active', onPress: activate, disabled }] : []),
    ...(onDelete
      ? [
          {
            label: 'Delete',
            onPress: () => onDelete(routine.id),
            destructive: true,
            disabled,
          },
        ]
      : []),
  ]

  if (isActive) {
    const segments = Math.max(1, totalCount || training.length || days.length)
    const activeIcon = <CalendarCheck size={18} color={colors.onFeatured} aria-hidden />
    return (
      <View className={disabled ? 'opacity-70' : ''}>
        <View className="gap-[6px] rounded-[17px] bg-featured px-[15px] py-[13px]">
          <View className="flex-row items-center justify-between gap-2">
            <Pressable
              className="min-w-0 flex-1 active:opacity-75"
              disabled={disabled || !onPress}
              onPress={() => onPress?.(routine)}
              accessibilityRole={onPress ? 'button' : undefined}
              accessibilityLabel={onPress ? `View routine ${routine.name}` : undefined}
              accessibilityState={{ disabled }}
            >
              <UiText textRole="rowTitle" style={{ color: colors.onFeatured }}>
                {routine.name}
              </UiText>
              <UiText textRole="caption" style={{ color: colors.onFeatured }}>
                {summary}
              </UiText>
            </Pressable>
            {actions.length > 0 ? (
              <View className="-mr-2">
                <ActionMenu
                  label={`More actions for ${routine.name}`}
                  trigger={activeIcon}
                  disabled={disabled}
                  onOpen={() => haptics.light()}
                  actions={actions}
                />
              </View>
            ) : (
              activeIcon
            )}
          </View>
          {!!routine.description?.trim() && (
            <UiText textRole="caption" style={{ color: colors.onFeatured }} numberOfLines={2}>
              {routine.description.trim()}
            </UiText>
          )}
          <View
            className="mt-[4px] flex-row gap-1"
            accessible
            accessibilityRole="progressbar"
            accessibilityValue={{ min: 0, max: segments, now: Math.min(completedCount, segments) }}
          >
            {Array.from({ length: segments }, (_, index) => (
              <View
                key={index}
                className="h-1 flex-1 rounded-full"
                style={{
                  backgroundColor: colors.onFeatured,
                  opacity: index < completedCount ? 1 : 0.25,
                }}
              />
            ))}
          </View>
        </View>

        {scheduleItems.length > 0 && (
          <View className="mt-1">
            {scheduleItems.map((item, idx) => (
              <Pressable
                key={item.key}
                disabled={disabled || !item.workoutId || !onOpenWorkout}
                onPress={() => item.workoutId && onOpenWorkout?.(item.workoutId)}
                accessibilityRole={item.workoutId && onOpenWorkout ? 'button' : undefined}
                accessibilityLabel={`${item.dayLabel}, ${item.title}, ${item.status}`}
                className={`min-h-[55px] flex-row items-center gap-3 py-[6px] active:bg-raised ${idx < scheduleItems.length - 1 ? 'border-b border-divider' : ''}`}
              >
                <UiText textRole="caption" className="w-[34px]">
                  {item.dayLabel}
                </UiText>
                <View className="min-w-0 flex-1 gap-[2px]">
                  <UiText textRole="bodyEmphasis" numberOfLines={1}>
                    {item.title}
                  </UiText>
                  <UiText textRole="caption">{item.status}</UiText>
                </View>
                {item.completed ? (
                  <Check size={16} color={colors.muted} aria-hidden />
                ) : (
                  <ChevronRight size={16} color={colors.muted} aria-hidden />
                )}
              </Pressable>
            ))}
          </View>
        )}
      </View>
    )
  }

  const badge = <TrainingBadge variant={weekly ? 'weekly' : 'cycle'} />

  return (
    <View
      className={`min-h-[55px] flex-row items-center gap-3 border-b border-divider py-[6px] ${disabled ? 'opacity-70' : ''}`}
    >
      {actions.length > 0 ? (
        <View className="-mx-[5px]">
          <ActionMenu
            label={`More actions for ${routine.name}`}
            trigger={badge}
            disabled={disabled}
            onOpen={() => haptics.light()}
            actions={actions}
          />
        </View>
      ) : (
        badge
      )}
      <Pressable
        className="min-h-touch min-w-0 flex-1 justify-center gap-[2px] py-1 active:opacity-75"
        disabled={disabled || !onPress}
        onPress={() => onPress?.(routine)}
        accessibilityRole={onPress ? 'button' : undefined}
        accessibilityLabel={onPress ? `View routine ${routine.name}` : undefined}
        accessibilityState={{ disabled }}
      >
        <UiText textRole="bodyEmphasis" numberOfLines={2}>
          {routine.name}
        </UiText>
        <UiText textRole="caption">{summary}</UiText>
      </Pressable>
      <ChevronRight size={16} color={colors.muted} aria-hidden />
    </View>
  )
}
