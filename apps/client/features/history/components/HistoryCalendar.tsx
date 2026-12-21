import { Pressable, useWindowDimensions, View } from 'react-native'
import { Button, IconButton, UiText } from '../../../components/ui/Controls'
import { useCadenceColors } from '../../../components/ui/useCadenceColors'
import { ChevronLeft, ChevronRight } from '../../../components/ui/icons'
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

const weekDays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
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
  const periodName = view === 'week' ? 'week' : 'month'

  return (
    <View className="gap-field">
      <View className="flex-row flex-wrap items-center justify-between gap-compact px-page">
        <UiText
          textRole="sectionHeading"
          accessibilityRole="header"
          accessibilityLabel={period}
          className="min-w-[78px] flex-1"
        >
          {view === 'week' && monthDate.getFullYear() === new Date().getFullYear()
            ? monthDate.toLocaleDateString(undefined, { month: compact ? 'short' : 'long' })
            : compact
              ? monthDate.toLocaleDateString(undefined, { month: 'short', year: 'numeric' })
              : period}
        </UiText>
        <View className="shrink-0 flex-row items-center gap-compact">
          <View className="flex-row items-center gap-compact">
            <IconButton
              variant="ghost"
              shape="control"
              accessibilityLabel={`Previous ${periodName}`}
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
              accessibilityLabel={`Next ${periodName}`}
              onPress={() => {
                haptics.selection()
                onNavigatePeriod(1)
              }}
              className="px-0"
            >
              <ChevronRight size={18} color={colors.accent} />
            </IconButton>
          </View>
          <View
            accessibilityRole="radiogroup"
            accessibilityLabel="Calendar view"
            className="flex-row gap-compact rounded-[18px] bg-surface p-compact"
          >
            {(['month', 'week'] as const).map((option) => (
              <Button
                key={option}
                variant={view === option ? 'primary' : 'ghost'}
                shape="control"
                density="compact"
                className="min-w-touch"
                accessibilityRole="radio"
                accessibilityLabel={option === 'month' ? 'Month' : 'Week'}
                accessibilityState={{ checked: view === option }}
                onPress={() => {
                  haptics.selection()
                  onViewChange(option)
                }}
              >
                <UiText textRole={view === option ? 'captionOnAccent' : 'caption'}>
                  {option === 'month' ? 'Month' : 'Week'}
                </UiText>
              </Button>
            ))}
          </View>
        </View>
      </View>

      <View className={width < 348 ? 'px-1' : 'px-page'}>
        {view === 'month' && (
          <View className="flex-row">
            {weekDays.map((day) => (
              <UiText key={day} textRole="meta" className="flex-1 py-compact text-center">
                {day}
              </UiText>
            ))}
          </View>
        )}
        <View>
          {Array.from({ length: visibleDays.length / 7 }, (_, row) => {
            const rowDays = visibleDays.slice(row * 7, row * 7 + 7)
            return (
              <View key={toISODate(rowDays[0].date)} className="flex-row">
                {rowDays.map((day) => {
                  const hasWorkouts = workoutDays.has(toISODate(day.date))
                  const label = fullDateFormatter.format(day.date)
                  const selected = day.isSelected
                  const today = day.isToday
                  return (
                    <Pressable
                      key={toISODate(day.date)}
                      className="min-h-touch min-w-touch flex-1 p-0.5 active:opacity-75"
                      accessibilityRole="button"
                      accessibilityLabel={`${label}${today ? ', today' : ''}${hasWorkouts ? ', completed session' : ''}`}
                      accessibilityState={{ selected }}
                      onPress={() => {
                        haptics.selection()
                        onSelectDate(day.date)
                      }}
                    >
                      <View
                        className={`flex-1 items-center justify-center ${view === 'week' ? 'min-h-[68px] rounded-[22px] gap-compact' : 'min-h-10 rounded-xl'} ${
                          selected
                            ? 'bg-accent'
                            : view === 'week'
                              ? today
                                ? 'border border-divider'
                                : ''
                              : today
                                ? 'border border-accent bg-surface'
                                : 'bg-surface'
                        }`}
                      >
                        {view === 'week' && (
                          <UiText textRole={selected ? 'captionOnAccent' : 'caption'}>
                            {weekDays[day.date.getDay() === 0 ? 6 : day.date.getDay() - 1]}
                          </UiText>
                        )}
                        <UiText
                          textRole={
                            view === 'week'
                              ? selected
                                ? 'bodyOnAccent'
                                : 'rowTitle'
                              : selected
                                ? 'captionOnAccent'
                                : today
                                  ? 'captionEmphasis'
                                  : 'caption'
                          }
                          style={{ fontVariant: ['tabular-nums'] }}
                          className={!day.inCurrentMonth && view === 'month' ? 'opacity-60' : ''}
                        >
                          {day.date.getDate()}
                        </UiText>
                        {view === 'week' && hasWorkouts ? (
                          <View
                            accessibilityElementsHidden
                            importantForAccessibility="no-hide-descendants"
                            className={`mb-[2px] h-[6px] w-[10px] -rotate-45 border-b-2 border-l-2 ${selected ? 'border-on-accent' : 'border-foreground'}`}
                          />
                        ) : (
                          <View
                            className={`mt-0.5 h-1.5 w-1.5 rounded-full ${
                              hasWorkouts
                                ? selected
                                  ? 'bg-on-accent'
                                  : 'bg-accent'
                                : view === 'week'
                                  ? 'bg-outline'
                                  : 'bg-transparent'
                            }`}
                            accessibilityElementsHidden
                            importantForAccessibility="no-hide-descendants"
                          />
                        )}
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
