import { useCallback, useState } from 'react'
import { Pressable, ScrollView, View } from 'react-native'
import { UiText } from './ui/Controls'
import { AlertTriangle, Check, ChevronLeft, ChevronRight } from './ui/icons'
import { useCadenceColors } from './ui/useCadenceColors'
import { haptics } from '../utils/haptics'
import type {
  TrainingHomeWeekDay,
  TrainingHomeWeekPlan,
} from '../features/training/hooks/useTrainingHomeController'

type WeeklyViewProps = {
  plan: Exclude<TrainingHomeWeekPlan, { kind: 'flexible' }>
  onSelectDate: (date: Date) => void
}

const dayLabelFormatter = new Intl.DateTimeFormat('en-US', {
  weekday: 'long',
  month: 'long',
  day: 'numeric',
})

function describeDay(day: TrainingHomeWeekDay): string {
  switch (day.kind) {
    case 'scheduled':
      return `scheduled workout: ${day.workout.title}`
    case 'unavailable':
      return 'scheduled workout unavailable'
    case 'rest':
      return 'rest day'
    case 'before-routine':
      return 'routine has not started'
    case 'unplanned':
      return 'no workout scheduled'
    case 'setup':
      return 'no routine set up'
    default: {
      const exhaustive: never = day
      return exhaustive
    }
  }
}

export function WeeklyView({ plan, onSelectDate }: WeeklyViewProps) {
  const [weekWidth, setWeekWidth] = useState(0)
  const [visibleWeek, setVisibleWeek] = useState(0)
  const colors = useCadenceColors()

  const syncVisibleWeek = useCallback((offsetX: number, layoutWidth: number) => {
    if (layoutWidth <= 0) return
    const next = Math.round(offsetX / layoutWidth)
    setVisibleWeek((prev) => (prev === next ? prev : next))
  }, [])

  return (
    <View className="flex-row items-center">
      <ScrollView
        className="flex-1"
        horizontal
        pagingEnabled
        scrollEnabled={plan.kind === 'cycle'}
        showsHorizontalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={(event) => {
          const { contentOffset, layoutMeasurement } = event.nativeEvent
          syncVisibleWeek(contentOffset.x, layoutMeasurement.width)
        }}
        onMomentumScrollEnd={(event) => {
          const { contentOffset, layoutMeasurement } = event.nativeEvent
          syncVisibleWeek(contentOffset.x, layoutMeasurement.width)
        }}
        onLayout={(event) => setWeekWidth(event.nativeEvent.layout.width)}
      >
        {Array.from({ length: plan.days.length / 7 }, (_, weekIndex) => (
          <View
            key={weekIndex}
            style={{ width: weekWidth }}
            className={`flex-row gap-[3px] ${plan.kind === 'setup' ? 'opacity-60' : ''}`}
          >
            {plan.days.slice(weekIndex * 7, (weekIndex + 1) * 7).map((day) => {
              const selected = plan.kind === 'cycle' && day.isSelected
              const canSelect = plan.kind === 'cycle'
              const dayLabel = dayLabelFormatter.format(day.date)
              const background = selected
                ? 'border-accent bg-accent'
                : day.isToday
                  ? 'border-divider'
                  : 'border-transparent'

              return (
                <Pressable
                  key={day.date.toISOString()}
                  className={`min-h-[54px] min-w-0 flex-1 items-center justify-center gap-[3px] rounded-full border py-1 ${background}`}
                  accessibilityRole={canSelect ? 'button' : undefined}
                  accessibilityLabel={`${dayLabel}, ${describeDay(day)}${day.completed ? ', completed session' : ''}`}
                  accessibilityState={{ selected, disabled: !canSelect }}
                  disabled={!canSelect}
                  onPress={
                    canSelect
                      ? () => {
                          haptics.selection()
                          onSelectDate(day.date)
                        }
                      : undefined
                  }
                >
                  <UiText
                    style={{ fontSize: 12, lineHeight: 15 }}
                    textRole={selected ? 'captionOnAccent' : 'caption'}
                  >
                    {day.weekday.slice(0, 1)}
                  </UiText>
                  <UiText
                    style={{ fontSize: 16, lineHeight: 18, fontVariant: ['tabular-nums'] }}
                    textRole={selected ? 'bodyOnAccent' : 'rowTitle'}
                  >
                    {day.date.getDate()}
                  </UiText>
                  <View className="h-[7px] items-center justify-center">
                    {day.completed ? (
                      <Check
                        size={12}
                        strokeWidth={3}
                        color={selected ? colors.onAccent : colors.foreground}
                        aria-hidden
                      />
                    ) : day.kind === 'unavailable' ? (
                      <AlertTriangle
                        size={12}
                        color={selected ? colors.onAccent : colors.muted}
                        aria-hidden
                      />
                    ) : (
                      <View
                        className={`h-[6px] w-[6px] rounded-full ${selected ? 'bg-on-accent' : day.kind === 'scheduled' ? 'bg-accent' : 'bg-outline'}`}
                      />
                    )}
                  </View>
                </Pressable>
              )
            })}
          </View>
        ))}
      </ScrollView>
      {plan.kind === 'cycle' && plan.days.length > 7 && (
        <View
          pointerEvents="none"
          className={visibleWeek > 0 ? 'absolute -left-[15px]' : 'absolute -right-[15px]'}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          {visibleWeek > 0 ? (
            <ChevronLeft size={12} color={colors.muted} aria-hidden />
          ) : (
            <ChevronRight size={12} color={colors.muted} aria-hidden />
          )}
        </View>
      )}
    </View>
  )
}
