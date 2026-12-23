import { RecordBadge } from './RecordBadge'
import { displayLoad } from '../../../utils/load'
import { useSettingsStore } from '../../settings/stores/settingsStore'
import { FlashList } from '@shopify/flash-list'
import { memo, type ReactNode } from 'react'
import { Pressable, View } from 'react-native'
import { useTabContentInset } from '../../../navigation/TabContentInset'
import { Button, UiText } from '../../../components/ui/Controls'
import { HistoryListSkeleton } from '../../../components/ui/Skeleton'
import { ChevronRight, Clock, Plus } from '../../../components/ui/icons'
import { useCadenceColors } from '../../../components/ui/useCadenceColors'

export type HistoryListItem = {
  id: string
  name: string
  date: Date
  duration: number
  totalSets: number
  totalVolume: number
  strengthSets: number
  intervals: number
  exerciseNames: string[]
  prCount: number
}

type Props = {
  screenHeader: ReactNode
  data: HistoryListItem[]
  monthDate?: Date
  filterDate: Date | null
  loading: boolean
  error: string | null
  refreshing: boolean
  onRefresh: () => void
  onRetry: () => Promise<void>
  onShowAll: () => void
  onPressItem: (item: HistoryListItem) => void
  hasWorkouts?: boolean
  onCreateWorkout?: () => void
  onGoHome?: () => void
}

function ErrorMessage({ error, onRetry }: { error: string; onRetry: () => Promise<void> }) {
  return (
    <View className="gap-compact rounded-control border border-divider bg-raised p-field">
      <UiText accessibilityRole="alert" textRole="bodyMuted">
        Could not load history: {error}
      </UiText>
      <Button
        variant="secondary"
        accessibilityLabel="Try again"
        onPress={() => void onRetry()}
        className="self-start"
      >
        Try again
      </Button>
    </View>
  )
}

const fullDateFormatter = new Intl.DateTimeFormat(undefined, {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
})
const timeFormatter = new Intl.DateTimeFormat(undefined, {
  hour: '2-digit',
  minute: '2-digit',
})
const shortMonthFormatter = new Intl.DateTimeFormat(undefined, {
  month: 'short',
})

const HistoryRecordRow = memo(function HistoryRecordRow({
  item,
  onPressItem,
}: {
  item: HistoryListItem
  onPressItem: (item: HistoryListItem) => void
}) {
  const colors = useCadenceColors()
  const unit = useSettingsStore((s) => s.bodyWeightUnit)
  const dateLabel = fullDateFormatter.format(item.date)
  const timeLabel = timeFormatter.format(item.date)
  const metrics = [
    `${Math.round(item.duration / 60)} min`,
    ...(item.strengthSets > 0
      ? [`${item.strengthSets} ${item.strengthSets === 1 ? 'set' : 'sets'}`]
      : []),
    ...(item.intervals > 0
      ? [`${item.intervals} ${item.intervals === 1 ? 'interval' : 'intervals'}`]
      : []),
  ]
  const volume =
    item.strengthSets > 0
      ? `, ${displayLoad(item.totalVolume, unit, 0).toLocaleString()} ${unit}·reps`
      : ''
  const records = item.prCount
    ? `, ${item.prCount} personal ${item.prCount === 1 ? 'record' : 'records'}`
    : ''

  return (
    <Pressable
      className="min-h-[58px] flex-row items-center gap-field border-b border-divider py-2 active:bg-raised"
      accessibilityRole="button"
      accessibilityLabel={`View ${item.name}, ${dateLabel} at ${timeLabel}, ${metrics.join(', ')}${volume}${records}`}
      onPress={() => onPressItem(item)}
    >
      <View className="min-w-[36px] items-center">
        <UiText textRole="rowTitle" tabular>
          {item.date.getDate()}
        </UiText>
        <UiText textRole="meta">{shortMonthFormatter.format(item.date)}</UiText>
        {item.date.getFullYear() !== new Date().getFullYear() && (
          <UiText textRole="meta">{item.date.getFullYear()}</UiText>
        )}
      </View>
      <View className="min-w-0 flex-1">
        <UiText textRole="bodyEmphasis">{item.name}</UiText>
        <UiText textRole="caption" tabular>
          {metrics.join(' · ')}
        </UiText>
      </View>
      {item.prCount ? (
        <RecordBadge count={item.prCount} />
      ) : (
        <ChevronRight size={16} color={colors.muted} />
      )}
    </Pressable>
  )
})

export default function HistoryList({
  screenHeader,
  data,
  monthDate,
  filterDate,
  loading,
  error,
  refreshing,
  onRefresh,
  onRetry,
  onShowAll,
  onPressItem,
  hasWorkouts = false,
  onCreateWorkout,
  onGoHome,
}: Props) {
  const bottomInset = useTabContentInset()
  const colors = useCadenceColors()
  const dateTitle = filterDate ? fullDateFormatter.format(filterDate) : undefined
  const activeMonth = monthDate ?? new Date()
  const monthCount = filterDate
    ? 0
    : data.filter(
        (item) =>
          item.date.getFullYear() === activeMonth.getFullYear() &&
          item.date.getMonth() === activeMonth.getMonth()
      ).length
  const now = new Date()
  const isCurrentMonth =
    activeMonth.getFullYear() === now.getFullYear() && activeMonth.getMonth() === now.getMonth()
  const countLabel =
    !filterDate && monthCount > 0
      ? `${monthCount} ${monthCount === 1 ? 'workout' : 'workouts'} ${isCurrentMonth ? 'this month' : `in ${shortMonthFormatter.format(activeMonth)}`}`
      : `${data.length} completed ${data.length === 1 ? 'session' : 'sessions'}`
  const listHeader = (
    <View className="w-full max-w-3xl self-center gap-field">
      {screenHeader}
      <View className="gap-field px-page pt-compact">
        <View className="flex-row flex-wrap items-center justify-between gap-compact">
          {dateTitle && (
            <UiText textRole="rowTitle" accessibilityRole="header">
              {dateTitle}
            </UiText>
          )}
          <UiText textRole="captionEmphasis" accessibilityRole="header" tabular>
            {countLabel}
          </UiText>
          {filterDate && (
            <Button
              variant="ghost"
              density="compact"
              accessibilityLabel="Show all sessions"
              onPress={onShowAll}
            >
              Show all
            </Button>
          )}
        </View>
        {!!error && data.length > 0 && <ErrorMessage error={error} onRetry={onRetry} />}
      </View>
    </View>
  )

  let emptyState: ReactNode
  if (error) {
    emptyState = (
      <View className="flex-1 items-start justify-center gap-field py-section">
        <UiText textRole="cardTitle" accessibilityRole="header">
          History is unavailable
        </UiText>
        <ErrorMessage error={error} onRetry={onRetry} />
      </View>
    )
  } else if (loading) {
    emptyState = <HistoryListSkeleton />
  } else if (filterDate) {
    emptyState = (
      <View className="flex-1 items-start justify-center gap-field py-section">
        <UiText textRole="cardTitle" accessibilityRole="header">
          No sessions on this day
        </UiText>
        <UiText textRole="bodyMuted">Choose another date or show your full history.</UiText>
        <Button variant="secondary" accessibilityLabel="Show all days" onPress={onShowAll}>
          Show all days
        </Button>
      </View>
    )
  } else {
    emptyState = (
      <View className="mt-1 gap-3">
        <View className="flex-row items-center gap-3 border-t border-divider py-[14px]">
          <View className="size-[34px] items-center justify-center rounded-[12px] bg-secondary-container">
            <Clock size={18} color={colors.onSecondaryContainer} aria-hidden />
          </View>
          <View className="min-w-0 flex-1">
            <UiText textRole="bodyEmphasis">No workouts logged</UiText>
            <UiText textRole="caption">
              Completed workouts and personal records will appear here.
            </UiText>
          </View>
        </View>
        {hasWorkouts
          ? onGoHome && (
              <Button shape="pill" onPress={onGoHome} className="min-h-9 self-start px-[14px]">
                <UiText textRole="buttonOnAccent">Go to Home</UiText>
              </Button>
            )
          : onCreateWorkout && (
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
    )
  }

  return (
    <FlashList
      data={data}
      renderItem={({ item }) => (
        <View className="px-page">
          <HistoryRecordRow item={item} onPressItem={onPressItem} />
        </View>
      )}
      keyExtractor={(item) => item.id}
      style={{ flex: 1 }}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{
        paddingHorizontal: 0,
        paddingBottom: bottomInset,
        flexGrow: data.length === 0 ? 1 : undefined,
      }}
      ListHeaderComponent={listHeader}
      ListEmptyComponent={
        loading && !error ? (
          <View className="flex-1">{emptyState}</View>
        ) : (
          <View className="flex-1 px-page">{emptyState}</View>
        )
      }
      ListFooterComponent={data.length > 0 ? <View className="h-field" /> : null}
      refreshing={refreshing}
      onRefresh={onRefresh}
      showsVerticalScrollIndicator={false}
    />
  )
}
