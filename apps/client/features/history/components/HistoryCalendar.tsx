import { Pressable, useWindowDimensions, View } from 'react-native'
import { Button, IconButton, UiText } from '../../../components/ui/Controls'
import { useCadenceColors } from '../../../components/ui/useCadenceColors'
import { ChevronDown, ChevronLeft, ChevronRight } from '../../../components/ui/icons'
import { haptics } from '../../../utils/haptics'
import { formatMonthYear, generateCalendar, sameDay, startOfWeek, toISODate } from './date'

export type HistoryCalendarView = 'month' | 'week'

export type HistoryCalendarProps = {
  monthDate: Date
  selectedDate: Date | null
  view: HistoryCalendarView
  workoutDays: Set<string>
  onNavigatePeriod: (offset: -1 | 1) => void
  onViewChange: (view: HistoryCalendarView) => void
  onSelectDate: (date: Date) => void
}

const weekDays = ['M', 'T', 'W', 'T', 'F', 'S', 'S']
const fullDateFormatter = new Intl.DateTimeFormat(undefined, {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
})

export function HistoryCalendar({
  monthDate,
  selectedDate,
  view,
  workoutDays,
  onNavigatePeriod,
  onViewChange,
  onSelectDate,
}: HistoryCalendarProps) {
  const colors = useCadenceColors()
  const { width, fontScale } = useWindowDimensions()
  const compact = width < 360 * (fontScale || 1)
  const days = generateCalendar(monthDate, selectedDate)
  const selectedWeek = startOfWeek(selectedDate ?? monthDate)
  const visibleDays =
    view === 'week' ? days.filter((day) => sameDay(startOfWeek(day.date), selectedWeek)) : days
  const period = formatMonthYear(monthDate)
  const nextView = view === 'week' ? 'month' : 'week'

  return (
    <View className="gap-field">
      <View className="flex-row flex-wrap items-center justify-between gap-compact px-page">
        <UiText
          textRole="rowTitle"
          accessibilityRole="header"
          accessibilityLabel={period}
          className="min-w-[78px] flex-1"
        >
          {compact
            ? monthDate.toLocaleDateString(undefined, { month: 'short', year: 'numeric' })
            : period}
        </UiText>
        <View className="shrink-0 flex-row items-center gap-compact">
          <View className="flex-row items-center gap-compact">
            <IconButton
              variant="ghost"
              shape="control"
              accessibilityLabel={`Previous ${view}`}
              onPress={() => {
                haptics.selection()
                onNavigatePeriod(-1)
              }}
              className="px-0"
            >
              <ChevronLeft size={18} color={colors.accent} />
            </IconButton>
            <IconButton
              variant="ghost"
              shape="control"
              accessibilityLabel={`Next ${view}`}
              onPress={() => {
                haptics.selection()
                onNavigatePeriod(1)
              }}
              className="px-0"
            >
              <ChevronRight size={18} color={colors.accent} />
            </IconButton>
          </View>
          <Button
            variant="ghost"
            density="compact"
            className="flex-row gap-compact"
            accessibilityLabel={nextView === 'month' ? 'Month' : 'Week'}
            accessibilityHint={`Switch to ${nextView} view`}
            onPress={() => {
              haptics.selection()
              onViewChange(nextView)
            }}
          >
            <UiText textRole="captionEmphasis">{nextView === 'month' ? 'Month' : 'Week'}</UiText>
            <ChevronDown size={15} color={colors.accent} />
          </Button>
        </View>
      </View>
      <View className={width < 348 ? 'px-1' : 'px-page'}>
        <View className="flex-row">
          {weekDays.map((day, index) => (
            <UiText
              key={`${day}-${index}`}
              textRole="meta"
              className="flex-1 pb-compact text-center"
            >
              {day}
            </UiText>
          ))}
        </View>
        <View>
          {Array.from({ length: visibleDays.length / 7 }, (_, row) => {
            const rowDays = visibleDays.slice(row * 7, row * 7 + 7)
            return (
              <View key={toISODate(rowDays[0].date)} className="flex-row">
                {rowDays.map((day) => {
                  if (view === 'month' && !day.inCurrentMonth) {
                    return (
                      <View key={toISODate(day.date)} className="min-h-touch min-w-touch flex-1" />
                    )
                  }
                  const hasWorkouts = workoutDays.has(toISODate(day.date))
                  const label = fullDateFormatter.format(day.date)
                  const selected = day.isSelected
                  const today = day.isToday
                  const highlighted = selected || (today && !selectedDate)
                  const shapeClass = today
                    ? 'rounded-tl-[12px] rounded-tr-[12px] rounded-bl-[12px] rounded-br-[4px]'
                    : 'rounded-[10px]'
                  return (
                    <Pressable
                      key={toISODate(day.date)}
                      className="min-h-touch min-w-touch flex-1 items-center justify-center active:opacity-75"
                      accessibilityRole="button"
                      accessibilityLabel={`${label}${today ? ', today' : ''}${hasWorkouts ? ', completed session' : ''}`}
                      accessibilityState={{ selected }}
                      onPress={() => {
                        haptics.selection()
                        onSelectDate(day.date)
                      }}
                    >
                      <View
                        className={`h-[34px] w-[85%] max-w-[39px] items-center justify-center ${shapeClass} ${
                          highlighted ? 'bg-accent' : hasWorkouts ? 'bg-session-complete' : ''
                        } ${today && !highlighted ? 'border border-accent' : ''}`}
                      >
                        <UiText
                          textRole={
                            highlighted
                              ? 'captionOnAccent'
                              : hasWorkouts
                                ? 'captionOnSessionComplete'
                                : 'body'
                          }
                          tabular
                          style={{ fontSize: 13 }}
                        >
                          {day.date.getDate()}
                        </UiText>
                      </View>
                    </Pressable>
                  )
                })}
              </View>
            )
          })}
        </View>
      </View>
    </View>
  )
}

export default HistoryCalendar
