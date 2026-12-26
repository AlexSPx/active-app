import { displayLoad } from '../utils/load'
import { useSettingsStore } from '../features/settings/stores/settingsStore'
import { memo, useCallback, useMemo, useState } from 'react'
import { useRouter } from 'expo-router'
import { ActivityIndicator, Pressable, useWindowDimensions, View } from 'react-native'
import { LineChart, yAxisSides } from 'react-native-gifted-charts'
import { useReducedMotion } from 'react-native-reanimated'
import { ActionMenu } from './ui/ActionMenu'
import { Button, UiText } from './ui/Controls'
import { useCadenceColors } from './ui/useCadenceColors'
import { ChevronRight } from './ui/icons'
import { useExerciseProgression } from '../features/exercises'
import type { WidgetConfig } from '../stores/widgetStore'
import { getMetricLabel, getMetricUnit } from '../stores/widgetStore'

interface ProgressionWidgetProps {
  config: Pick<WidgetConfig, 'exerciseId' | 'exerciseName' | 'metric'> & { position?: number }
  preview?: boolean
  onOpen?: () => void
  detail?: boolean
  compactHome?: boolean
  onManage?: () => void
  onRemove?: () => void
}

const Y_AXIS_LABEL_WIDTH = 44
const PLOT_INSET = 8
const RANGES = ['1M', '3M', '6M', 'All'] as const

const progressionDateFormatter = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
})
const progressionDateWithYearFormatter = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})
const compactIntFormatter = new Intl.NumberFormat('en-US', {
  notation: 'compact',
  maximumFractionDigits: 0,
})
const compactDecimalFormatter = new Intl.NumberFormat('en-US', {
  notation: 'compact',
  maximumFractionDigits: 1,
})

function formatProgressionDate(date: string, year = false): string {
  const parsed = new Date(`${date}T12:00:00`)
  return (year ? progressionDateWithYearFormatter : progressionDateFormatter).format(parsed)
}

type ChartPoint = { value: number; label: string; spacing?: number }
const yAxisLabelContainerStyle = {
  justifyContent: 'flex-end' as const,
  alignItems: 'center' as const,
  paddingRight: PLOT_INSET,
}

const ProgressionChart = memo(function ProgressionChart({
  chartData,
  chartWidth,
  chartScale,
  detail,
  preview,
  reduceMotion,
  accentColor,
  dividerColor,
  mutedColor,
  yAxisLabelWidth,
  alignYAxisLeft,
  sections,
  axisStart,
  axisStep,
  hasDecimalValues,
  initialSpacing,
  onPlotWidth,
}: {
  chartData: ChartPoint[]
  chartWidth: number
  chartScale: number
  detail: boolean
  preview: boolean
  reduceMotion: boolean
  accentColor: string
  dividerColor: string
  mutedColor: string
  yAxisLabelWidth: number
  alignYAxisLeft?: boolean
  sections: number
  axisStart: number
  axisStep: number
  hasDecimalValues: boolean
  initialSpacing: number
  onPlotWidth: (width: number) => void
}) {
  const yAxisTextStyle = useMemo(
    () => ({
      color: mutedColor,
      fontSize: 10,
      lineHeight: 14,
      width: '100%' as const,
      textAlign: (alignYAxisLeft ? 'left' : 'right') as 'left' | 'right',
      includeFontPadding: false,
      fontVariant: ['tabular-nums' as const],
    }),
    [alignYAxisLeft, mutedColor]
  )
  const formatYLabel = useCallback(
    (label: string) =>
      (hasDecimalValues ? compactDecimalFormatter : compactIntFormatter).format(Number(label)),
    [hasDecimalValues]
  )

  // Gifted Charts closes the area using the default spacing even when points have individual gaps.
  const intervals = chartData.length - 1
  const plotSpan =
    chartData[0]?.spacing == null
      ? Math.max(0, chartWidth - PLOT_INSET * 2)
      : chartData.reduce((sum, point) => sum + (point.spacing ?? 0), 0)

  return (
    <View className="w-full" onLayout={(event) => onPlotWidth(event.nativeEvent.layout.width)}>
      {chartWidth > 0 && (
        <LineChart
          data={chartData}
          isAnimated={!preview && !reduceMotion}
          animationDuration={650}
          width={chartWidth}
          height={(detail ? 176 : 48) * chartScale}
          color={accentColor}
          thickness={2.4}
          areaChart
          startFillColor={accentColor}
          endFillColor={accentColor}
          startOpacity={0.08}
          endOpacity={0.08}
          dashWidth={3}
          dashGap={3}
          dataPointsColor={accentColor}
          dataPointsRadius={detail ? 3.5 : 2.6}
          spacing={intervals > 0 ? plotSpan / intervals : 0}
          yAxisSide={yAxisSides.LEFT}
          yAxisLabelWidth={yAxisLabelWidth}
          yAxisLabelContainerStyle={yAxisLabelContainerStyle}
          yAxisThickness={0}
          noOfSections={sections}
          yAxisOffset={axisStart}
          stepValue={axisStep}
          maxValue={axisStep * sections}
          showFractionalValues={hasDecimalValues}
          roundToDigits={hasDecimalValues ? 1 : 0}
          yAxisTextStyle={yAxisTextStyle}
          formatYLabel={formatYLabel}
          rulesColor={dividerColor}
          rulesLength={chartWidth}
          xAxisLength={chartWidth}
          disableScroll
          xAxisColor={dividerColor}
          yAxisColor="transparent"
          backgroundColor="transparent"
          initialSpacing={initialSpacing}
          endSpacing={PLOT_INSET}
        />
      )}
    </View>
  )
})

export function ProgressionWidget({
  config,
  preview = false,
  onOpen,
  detail = false,
  compactHome = false,
  onManage,
  onRemove,
}: ProgressionWidgetProps) {
  const { data, isLoading, error, refetch } = useExerciseProgression(
    config.exerciseId,
    config.exerciseName
  )
  const router = useRouter()
  const reduceMotion = useReducedMotion()
  const unit = useSettingsStore((s) => s.bodyWeightUnit)
  const colors = useCadenceColors()
  const [width, setWidth] = useState(0)
  const [pressed, setPressed] = useState(false)
  const [range, setRange] = useState<ProgressionRange>('3M')
  const [expanded, setExpanded] = useState(false)
  const showPeak = detail || compactHome
  const period = showPeak ? range : 'All'
  const { fontScale } = useWindowDimensions()
  const chartScale = Math.max(1, fontScale)
  const yAxisLabelWidth = (showPeak ? 32 : Y_AXIS_LABEL_WIDTH) * chartScale
  const axisUnitLabel = getMetricUnit(config.metric).replace('kg', unit)
  const points =
    config.metric === 'oneRm'
      ? data?.oneRmProgression
      : config.metric === 'volume'
        ? data?.volumeProgression
        : data?.maxWeightProgression
  const chartWidth = Math.max(0, width - yAxisLabelWidth - PLOT_INSET)
  const sections = 2
  const {
    visiblePoints,
    value,
    chartData,
    hasDecimalValues,
    axisStart,
    axisStep,
    firstDate,
    lastDate,
    showYear,
    initialSpacing,
    dateRangeLabel,
  } = useMemo(() => {
    const source = (points ?? []).map((point) => ({
      ...point,
      value: displayLoad(point.value, unit, config.metric === 'volume' ? 0 : 2),
    }))
    const { start: startDate, end: endDate } = progressionDomain(source, period)
    const filtered = pointsInDomain(source, startDate, endDate)
    const computedData: ChartPoint[] = filtered.map((point) => ({
      value: point.value,
      label: '',
    }))
    const decimals = computedData.some((point) => !Number.isInteger(point.value))
    const axisUnit = 5
    const minimum = computedData.length ? Math.min(...computedData.map((point) => point.value)) : 0
    const maximum = computedData.length ? Math.max(...computedData.map((point) => point.value)) : 0
    const padding = Math.max((maximum - minimum) * 0.1, maximum * 0.05, axisUnit)
    const fitToData = showPeak && maximum > minimum
    const start = fitToData
      ? minimum
      : Math.max(0, Math.floor((minimum - padding) / axisUnit) * axisUnit)
    const step = fitToData
      ? (maximum - minimum) / sections
      : Math.ceil((maximum + padding - start) / sections / axisUnit) * axisUnit
    const includeYear = !!startDate && !!endDate && startDate.slice(0, 4) !== endDate.slice(0, 4)
    if (showPeak && computedData.length > 1 && startDate && endDate) {
      const span = Date.parse(endDate) - Date.parse(startDate)
      computedData.forEach((point, index) => {
        if (index < computedData.length - 1)
          point.spacing = span
            ? ((Date.parse(filtered[index + 1].date) - Date.parse(filtered[index].date)) / span) *
              Math.max(0, chartWidth - PLOT_INSET * 2)
            : 0
      })
    }
    const initSpacing =
      showPeak && startDate && endDate && filtered[0]
        ? PLOT_INSET +
          (Date.parse(startDate) === Date.parse(endDate)
            ? 0.5
            : (Date.parse(filtered[0].date) - Date.parse(startDate)) /
              (Date.parse(endDate) - Date.parse(startDate))) *
            Math.max(0, chartWidth - PLOT_INSET * 2)
        : computedData.length === 1
          ? chartWidth / 2
          : PLOT_INSET
    const rangeLabel =
      startDate && endDate
        ? `Trend from ${formatProgressionDate(startDate, includeYear)} to ${formatProgressionDate(endDate, includeYear)}`
        : undefined
    return {
      visiblePoints: filtered,
      value: showPeak && filtered.length ? maximum : filtered.at(-1)?.value,
      chartData: computedData,
      hasDecimalValues: decimals || !Number.isInteger(step),
      axisStart: start,
      axisStep: step,
      firstDate: startDate,
      lastDate: endDate,
      showYear: includeYear,
      initialSpacing: initSpacing,
      dateRangeLabel: rangeLabel,
    }
  }, [points, unit, config.metric, showPeak, period, sections, chartWidth])
  const delta =
    value === undefined || (!showPeak && visiblePoints.length < 2)
      ? undefined
      : Number((value - visiblePoints[0].value).toFixed(2))
  const gain =
    delta === undefined
      ? undefined
      : `${delta >= 0 ? '+' : ''}${delta.toLocaleString()} ${axisUnitLabel}`
  const noHistory = error === 'No exercise data available'

  return (
    <View className="w-full gap-field">
      {detail && (
        <View className="gap-compact">
          <UiText textRole="sectionHeading" accessibilityRole="header">
            {data?.exerciseName ?? config.exerciseName}
          </UiText>
          <UiText textRole="bodyMuted">{getMetricLabel(config.metric)}</UiText>
        </View>
      )}
      {detail && value !== undefined && (
        <View className="flex-row flex-wrap items-center justify-between gap-compact">
          <UiText textRole="metric">
            {value.toLocaleString()} {axisUnitLabel}
          </UiText>
          <View className="min-h-6 justify-center rounded-[9px] bg-featured px-2">
            <UiText textRole="captionEmphasis" style={{ color: colors.onFeatured }}>
              {gain}
            </UiText>
          </View>
        </View>
      )}
      {detail && (
        <View
          className="flex-row gap-[6px]"
          accessibilityRole="radiogroup"
          accessibilityLabel="Progress period"
        >
          {RANGES.map((period) => (
            <Pressable
              key={period}
              className={`min-h-8 flex-1 items-center justify-center rounded-[9px] border ${range === period ? 'bg-raised border-transparent' : 'border-divider'}`}
              hitSlop={{ top: 6, bottom: 6 }}
              accessibilityRole="radio"
              accessibilityState={{ checked: range === period }}
              onPress={() => {
                setRange(period)
                setExpanded(false)
              }}
            >
              <UiText textRole={range === period ? 'captionEmphasis' : 'caption'}>{period}</UiText>
            </Pressable>
          ))}
        </View>
      )}

      <View
        className={`w-full gap-compact ${detail ? '' : compactHome ? 'border-b border-divider pb-field' : 'rounded-card px-card pb-card pt-compact'} ${pressed ? 'bg-raised' : compactHome || detail ? 'bg-background' : 'bg-surface'}`}
      >
        {!detail && (
          <View className="flex-row items-start justify-between gap-compact">
            <Pressable
              className="min-h-touch min-w-0 flex-1 flex-row items-center gap-compact"
              disabled={!onOpen || preview}
              accessibilityRole={onOpen && !preview ? 'button' : undefined}
              accessibilityLabel={
                onOpen && !preview
                  ? `Open ${config.exerciseName} ${getMetricLabel(config.metric)} progress`
                  : undefined
              }
              onPress={onOpen}
              onPressIn={() => setPressed(true)}
              onPressOut={() => setPressed(false)}
            >
              <View className="min-w-0 flex-1 gap-[2px]">
                <UiText textRole="rowTitle" accessibilityRole="header">
                  {data?.exerciseName ?? config.exerciseName}
                </UiText>
                <UiText textRole={compactHome ? 'meta' : 'rowSummary'}>
                  {getMetricLabel(config.metric)}
                  {compactHome ? ' · 3 months' : ''}
                </UiText>
              </View>
              {compactHome && value !== undefined && (
                <View className="shrink items-end">
                  <UiText textRole="rowTitle">
                    {value.toLocaleString()} {axisUnitLabel}
                  </UiText>
                  {gain && (
                    <UiText textRole="meta" style={{ color: colors.trend }}>
                      {gain} ↗
                    </UiText>
                  )}
                </View>
              )}
              {onOpen && !preview && !compactHome && (
                <ChevronRight size={18} color={colors.muted} aria-hidden />
              )}
            </Pressable>
            {!preview && !compactHome && (onManage || onRemove) && (
              <ActionMenu
                label={`Actions for ${config.exerciseName} progression widget`}
                actions={[
                  ...(onManage ? [{ label: 'Manage widgets', onPress: onManage }] : []),
                  ...(onRemove
                    ? [{ label: 'Remove widget', destructive: true, onPress: onRemove }]
                    : []),
                ]}
              />
            )}
          </View>
        )}
        {!showPeak && value !== undefined && (
          <View className="flex-row flex-wrap items-center justify-between gap-compact">
            <View>
              <View className="flex-row items-baseline gap-compact">
                <UiText textRole="metric">{value.toLocaleString()}</UiText>
                <UiText textRole="sectionHeading">{axisUnitLabel}</UiText>
              </View>
            </View>
            {delta !== undefined ? (
              <UiText
                textRole="rowSummary"
                style={{ color: delta >= 0 ? colors.trend : colors.muted }}
              >
                {delta > 0 ? '+' : ''}
                {delta.toLocaleString()} {axisUnitLabel}
                {' since start'}
              </UiText>
            ) : null}
          </View>
        )}
        {isLoading && (
          <View className="items-center gap-compact py-field">
            <ActivityIndicator size="small" color={colors.accent} />
            <UiText textRole="caption">Loading progression...</UiText>
          </View>
        )}

        {error && !noHistory && !isLoading && (
          <View className="gap-compact">
            <UiText textRole="captionDestructive" selectable>
              {error}
            </UiText>
            <Button variant="ghost" className="justify-start px-0" onPress={() => void refetch()}>
              <UiText textRole="captionEmphasis">Retry</UiText>
            </Button>
          </View>
        )}

        {chartData.length > 0 && (
          <Pressable
            className="w-full gap-compact"
            disabled={!onOpen || preview}
            accessible
            accessibilityRole={onOpen && !preview ? 'button' : undefined}
            accessibilityLabel={
              onOpen && !preview
                ? `Open ${config.exerciseName} ${getMetricLabel(config.metric)} progress, ${dateRangeLabel ?? 'chart'}`
                : dateRangeLabel
            }
            onPress={onOpen && !preview ? onOpen : undefined}
            onPressIn={() => setPressed(true)}
            onPressOut={() => setPressed(false)}
          >
            <ProgressionChart
              chartData={chartData}
              chartWidth={chartWidth}
              chartScale={chartScale}
              detail={detail}
              preview={preview}
              reduceMotion={!!reduceMotion}
              accentColor={
                (config.position ?? 0) % 2 ? colors.accent : (colors.trend ?? colors.accent)
              }
              dividerColor={colors.divider}
              mutedColor={colors.muted}
              yAxisLabelWidth={yAxisLabelWidth}
              alignYAxisLeft={showPeak}
              sections={sections}
              axisStart={axisStart}
              axisStep={axisStep}
              hasDecimalValues={hasDecimalValues}
              initialSpacing={initialSpacing}
              onPlotWidth={setWidth}
            />
            <View
              className={`flex-row gap-field ${firstDate === lastDate ? 'justify-center' : 'justify-between'}`}
              style={{ paddingLeft: yAxisLabelWidth + PLOT_INSET, paddingRight: PLOT_INSET }}
            >
              {firstDate && (
                <UiText textRole="meta">{formatProgressionDate(firstDate, showYear)}</UiText>
              )}
              {lastDate && lastDate !== firstDate && (
                <UiText textRole="meta">{formatProgressionDate(lastDate, showYear)}</UiText>
              )}
            </View>
          </Pressable>
        )}

        {detail && firstDate && lastDate && chartData.length === 0 && (
          <UiText textRole="meta">
            {formatProgressionDate(firstDate, showYear)} –{' '}
            {formatProgressionDate(lastDate, showYear)}
          </UiText>
        )}
        {!isLoading && (noHistory || (data && chartData.length === 0)) && (
          <UiText textRole="caption">
            {showPeak && data
              ? 'No progress recorded in this period.'
              : compactHome
                ? 'No history yet.'
                : 'No recorded progress yet. Complete a workout with this exercise to see your trend.'}
          </UiText>
        )}
      </View>
      {detail && visiblePoints.length > 0 && (
        <View>
          <UiText textRole="rowTitle" accessibilityRole="header">
            Recent sessions
          </UiText>
          {visiblePoints
            .slice(expanded ? 0 : -3)
            .reverse()
            .map((point, index) => (
              <Pressable
                key={`${point.workoutRecord?.id}-${index}`}
                className="min-h-touch flex-row items-center justify-between gap-field border-b border-divider py-compact active:bg-raised"
                disabled={!point.workoutRecord}
                accessibilityRole={point.workoutRecord ? 'button' : 'text'}
                accessibilityLabel={`${point.workoutRecord ? point.workoutRecord.name + ', ' : ''}${formatProgressionDate(point.date, true)}, ${point.value} ${axisUnitLabel}`}
                onPress={() =>
                  point.workoutRecord &&
                  router.push({
                    pathname: '/(tabs)/(history)/record/[id]',
                    params: { id: point.workoutRecord.id },
                  })
                }
              >
                <UiText textRole="bodyEmphasis">
                  {formatProgressionDate(point.date, showYear)}
                </UiText>
                <UiText textRole="body">
                  {point.value.toLocaleString()} {axisUnitLabel}
                </UiText>
              </Pressable>
            ))}
          {visiblePoints.length > 3 && (
            <Button variant="ghost" onPress={() => setExpanded(!expanded)}>
              {expanded ? 'Show fewer sessions' : 'Show all sessions'}
            </Button>
          )}
        </View>
      )}
    </View>
  )
}

type ProgressionRange = '1M' | '3M' | '6M' | 'All'

export function progressionDomain(
  points: { date: string }[],
  range: ProgressionRange,
  now = new Date()
) {
  const end = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()))
  const key = (date: Date) => date.toISOString().slice(0, 10)
  if (range === 'All') return { start: points[0]?.date, end: points[points.length - 1]?.date }
  const months = range === '1M' ? 1 : range === '3M' ? 3 : 6
  const start = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() - months, 1))
  start.setUTCDate(
    Math.min(
      end.getUTCDate(),
      new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0)).getUTCDate()
    )
  )
  return { start: key(start), end: key(end) }
}

export function filterProgression<T extends { date: string }>(
  points: T[],
  range: ProgressionRange,
  now = new Date()
): T[] {
  const { start, end } = progressionDomain(points, range, now)
  return pointsInDomain(points, start, end)
}

function pointsInDomain<T extends { date: string }>(points: T[], start?: string, end?: string) {
  return start && end ? points.filter((point) => point.date >= start && point.date <= end) : []
}

export default ProgressionWidget
