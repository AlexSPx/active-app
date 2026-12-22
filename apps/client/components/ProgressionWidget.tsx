import { displayLoad } from '../utils/load'
import { useSettingsStore } from '../features/settings/stores/settingsStore'
import { memo, useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'expo-router'
import { ActivityIndicator, I18nManager, Pressable, useWindowDimensions, View } from 'react-native'
import { LineChart, yAxisSides } from 'react-native-gifted-charts'
import Svg, { Line } from 'react-native-svg'
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import { ActionMenu } from './ui/ActionMenu'
import { Button, UiText } from './ui/Controls'
import { useCadenceColors } from './ui/useCadenceColors'
import { ChevronRight } from './ui/icons'
import { useExerciseProgression } from '../features/exercises'
import type { WidgetConfig } from '../stores/widgetStore'
import { getMetricLabel, getMetricUnit } from '../stores/widgetStore'

interface ProgressionWidgetProps {
  config: Pick<WidgetConfig, 'exerciseId' | 'exerciseName' | 'metric'>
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

function showYearWidth(firstDate?: string, lastDate?: string) {
  return firstDate && lastDate && firstDate.slice(0, 4) !== lastDate.slice(0, 4) ? 100 : 65
}

const progressionDateFormatter = new Intl.DateTimeFormat('en-US', {
  day: 'numeric',
  month: 'short',
})
const progressionDateWithYearFormatter = new Intl.DateTimeFormat('en-US', {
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

type ChartPoint = { value: number; label: string; spacing?: number; dataPointRadius?: number }
type DateTick = { date: string; x: number }

const yAxisLabelContainerStyle = {
  justifyContent: 'flex-end' as const,
  alignItems: 'center' as const,
  paddingRight: PLOT_INSET,
}

const ProgressionChart = memo(function ProgressionChart({
  chartData,
  dateTicks,
  chartWidth,
  chartScale,
  detail,
  preview,
  reduceMotion,
  accentColor,
  dividerColor,
  mutedColor,
  yAxisLabelWidth,
  sections,
  axisStart,
  axisStep,
  hasDecimalValues,
  initialSpacing,
  onPlotWidth,
}: {
  chartData: ChartPoint[]
  dateTicks: DateTick[]
  chartWidth: number
  chartScale: number
  detail: boolean
  preview: boolean
  reduceMotion: boolean
  accentColor: string
  dividerColor: string
  mutedColor: string
  yAxisLabelWidth: number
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
      textAlign: 'right' as const,
      includeFontPadding: false,
      fontVariant: ['tabular-nums' as const],
    }),
    [mutedColor]
  )
  const formatYLabel = useCallback(
    (label: string) =>
      (hasDecimalValues ? compactDecimalFormatter : compactIntFormatter).format(Number(label)),
    [hasDecimalValues]
  )

  return (
    <View className="w-full" onLayout={(event) => onPlotWidth(event.nativeEvent.layout.width)}>
      {detail && dateTicks.length > 0 && (
        <Svg
          pointerEvents="none"
          style={{ position: 'absolute', top: 10, left: 0 }}
          width={chartWidth}
          height={160 * chartScale}
        >
          {dateTicks.map((tick) => (
            <Line
              key={tick.date}
              x1={tick.x}
              x2={tick.x}
              y1={0}
              y2={160 * chartScale}
              stroke={dividerColor}
              strokeWidth={1}
              strokeDasharray="2,4"
            />
          ))}
        </Svg>
      )}
      {chartWidth > 0 && (
        <LineChart
          data={chartData}
          isAnimated={!preview && !reduceMotion}
          animationDuration={650}
          width={chartWidth}
          height={(detail ? 160 : 48) * chartScale}
          color={accentColor}
          thickness={2.5}
          areaChart
          startFillColor={accentColor}
          endFillColor={accentColor}
          startOpacity={0.19}
          endOpacity={0}
          dashWidth={3}
          dashGap={5}
          dataPointsColor={accentColor}
          dataPointsRadius={3}
          spacing={
            chartData.length > 1
              ? Math.max(0, chartWidth - PLOT_INSET * 2) / (chartData.length - 1)
              : 0
          }
          yAxisSide={yAxisSides.RIGHT}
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
  const [range, setRange] = useState<'1M' | '3M' | '6M' | 'All'>('All')
  const [rangeWidth, setRangeWidth] = useState(0)
  const selectedIndex = useSharedValue(RANGES.indexOf(range))
  const rangeButtonWidth = Math.max(0, (rangeWidth - 8) / RANGES.length)
  const isRTL = I18nManager.isRTL
  useEffect(() => {
    selectedIndex.value = withTiming(RANGES.indexOf(range), {
      duration: 260,
      easing: Easing.out(Easing.cubic),
      reduceMotion: ReduceMotion.System,
    })
  }, [range, selectedIndex])
  const highlightStyle = useAnimatedStyle(() => ({
    transform: [
      {
        translateX: (isRTL ? -selectedIndex.value : selectedIndex.value) * rangeButtonWidth,
      },
    ],
  }))
  const { fontScale } = useWindowDimensions()
  const chartScale = Math.max(1, fontScale)
  const yAxisLabelWidth = Y_AXIS_LABEL_WIDTH * chartScale
  const axisUnitLabel = getMetricUnit(config.metric).replace('kg', unit)
  const points =
    config.metric === 'oneRm'
      ? data?.oneRmProgression
      : config.metric === 'volume'
        ? data?.volumeProgression
        : data?.maxWeightProgression
  const chartWidth = Math.max(0, width - yAxisLabelWidth - PLOT_INSET)
  const sections = detail ? 4 : 2
  const {
    visiblePoints,
    chartData,
    hasDecimalValues,
    axisStart,
    axisStep,
    firstDate,
    lastDate,
    dateTicks,
    showYear,
    initialSpacing,
    dateRangeLabel,
  } = useMemo(() => {
    const source = (points ?? []).map((point) => ({
      ...point,
      value: displayLoad(point.value, unit, config.metric === 'volume' ? 0 : 2),
    }))
    const domain = progressionDomain(source, range)
    const filtered = detail ? filterProgression(source, range) : source
    const computedData: ChartPoint[] = filtered.map((point, index) => ({
      value: point.value,
      label: '',
      ...(index === filtered.length - 1 ? { dataPointRadius: 5 } : {}),
      ...(detail && index < filtered.length - 1 ? { spacing: 0 } : {}),
    }))
    const decimals = computedData.some((point) => !Number.isInteger(point.value))
    const axisUnit = 5
    const minimum = computedData.length ? Math.min(...computedData.map((point) => point.value)) : 0
    const maximum = computedData.length ? Math.max(...computedData.map((point) => point.value)) : 0
    const padding = Math.max((maximum - minimum) * 0.1, maximum * 0.05, axisUnit)
    const start = Math.max(0, Math.floor((minimum - padding) / axisUnit) * axisUnit)
    const step = Math.ceil((maximum + padding - start) / sections / axisUnit) * axisUnit
    const startDate = detail ? domain.start : filtered[0]?.date
    const endDate = detail ? domain.end : filtered[filtered.length - 1]?.date
    const dayCount =
      startDate && endDate
        ? Math.max(1, (Date.parse(endDate) - Date.parse(startDate)) / 86_400_000)
        : 1
    const tickCount =
      startDate === endDate
        ? 1
        : Math.min(
            dayCount + 1,
            5,
            Math.max(2, Math.floor(chartWidth / (showYearWidth(startDate, endDate) * chartScale)))
          )
    const ticks: DateTick[] =
      detail && startDate && endDate && chartWidth > 0
        ? Array.from({ length: tickCount }, (_, index) => {
            const day = startDate === endDate ? 0 : Math.round((dayCount * index) / (tickCount - 1))
            return {
              date: new Date(Date.parse(startDate) + day * 86_400_000).toISOString().slice(0, 10),
              x:
                startDate === endDate
                  ? chartWidth / 2
                  : PLOT_INSET + (day / dayCount) * Math.max(0, chartWidth - PLOT_INSET * 2),
            }
          })
        : []
    const includeYear = !!startDate && !!endDate && startDate.slice(0, 4) !== endDate.slice(0, 4)
    if (detail && computedData.length > 1 && startDate && endDate) {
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
      detail && startDate && endDate && filtered[0]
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
      chartData: computedData,
      hasDecimalValues: decimals,
      axisStart: start,
      axisStep: step,
      firstDate: startDate,
      lastDate: endDate,
      dateTicks: ticks,
      showYear: includeYear,
      initialSpacing: initSpacing,
      dateRangeLabel: rangeLabel,
    }
  }, [points, unit, config.metric, detail, range, sections, chartWidth, chartScale])
  const value = visiblePoints.at(-1)?.value
  const best =
    detail && visiblePoints.length
      ? Math.max(...visiblePoints.map((point) => point.value))
      : undefined
  const delta =
    value === undefined || visiblePoints.length < 2
      ? undefined
      : Number((value - visiblePoints[0].value).toFixed(2))
  const noHistory = error === 'No exercise data available'

  return (
    <View className="w-full gap-field">
      {detail && (
        <View className="gap-compact">
          <UiText textRole="sectionHeading" accessibilityRole="header">
            {data?.exerciseName ?? config.exerciseName}
          </UiText>
          <UiText textRole="bodyMuted">{getMetricLabel(config.metric)} by session</UiText>
        </View>
      )}
      {detail && (
        <View
          className="flex-row rounded-[19px] bg-surface p-1"
          accessibilityRole="radiogroup"
          accessibilityLabel="Progress period"
          onLayout={(event) => setRangeWidth(event.nativeEvent.layout.width)}
        >
          {rangeWidth > 0 && (
            <Animated.View
              testID="progress-range-highlight"
              pointerEvents="none"
              accessible={false}
              className="absolute rounded-control bg-accent"
              style={[{ start: 4, top: 4, bottom: 4, width: rangeButtonWidth }, highlightStyle]}
            />
          )}
          {RANGES.map((period) => (
            <Pressable
              key={period}
              className="h-8 min-h-touch min-w-0 flex-1 items-center justify-center rounded-control"
              accessibilityRole="radio"
              accessibilityState={{ checked: range === period }}
              onPress={() => setRange(period)}
            >
              <UiText textRole={range === period ? 'bodyOnAccent' : 'bodyMuted'}>{period}</UiText>
            </Pressable>
          ))}
        </View>
      )}

      <View
        className={`w-full gap-compact ${compactHome ? 'border-b border-divider pb-field' : 'rounded-card px-card pb-card'} ${detail ? 'pt-card' : 'pt-compact'} ${pressed ? 'bg-raised' : compactHome ? 'bg-background' : 'bg-surface'}`}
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
                <UiText textRole="rowSummary">{getMetricLabel(config.metric)}</UiText>
              </View>
              {compactHome && value !== undefined && (
                <View className="shrink items-end">
                  <UiText textRole="rowTitle">
                    {value.toLocaleString()} {axisUnitLabel}
                  </UiText>
                  {delta !== undefined && (
                    <UiText
                      textRole="rowSummary"
                      style={{ color: delta >= 0 ? colors.trend : colors.muted }}
                    >
                      {delta > 0 ? '+' : ''}
                      {delta.toLocaleString()} {axisUnitLabel}
                    </UiText>
                  )}
                </View>
              )}
              {onOpen && !preview && !compactHome && (
                <ChevronRight size={18} color={colors.muted} aria-hidden />
              )}
            </Pressable>
            {!preview && (onManage || onRemove) && (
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
        {!compactHome && value !== undefined && (
          <View className="flex-row flex-wrap items-center justify-between gap-compact">
            <View>
              {detail && <UiText textRole="rowSummary">Latest</UiText>}
              <View className="flex-row items-baseline gap-compact">
                <UiText textRole="metric">{value.toLocaleString()}</UiText>
                <UiText textRole="sectionHeading">{axisUnitLabel}</UiText>
              </View>
            </View>
            {best !== undefined ? (
              <View className="items-end">
                <UiText textRole="rowSummary">Best in selected period</UiText>
                <View className="flex-row items-baseline gap-compact">
                  <UiText textRole="rowTitle">{best.toLocaleString()}</UiText>
                  <UiText textRole="rowTitle">{axisUnitLabel}</UiText>
                </View>
              </View>
            ) : delta !== undefined ? (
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
              dateTicks={dateTicks}
              chartWidth={chartWidth}
              chartScale={chartScale}
              detail={detail}
              preview={preview}
              reduceMotion={!!reduceMotion}
              accentColor={colors.trend ?? colors.accent}
              dividerColor={colors.divider}
              mutedColor={colors.muted}
              yAxisLabelWidth={yAxisLabelWidth}
              sections={sections}
              axisStart={axisStart}
              axisStep={axisStep}
              hasDecimalValues={hasDecimalValues}
              initialSpacing={initialSpacing}
              onPlotWidth={setWidth}
            />
            {detail && dateTicks.length > 0 ? (
              <View style={{ width: chartWidth, height: 20 }}>
                {dateTicks.map((tick) => {
                  const labelWidth = Math.min(
                    chartWidth,
                    showYearWidth(firstDate, lastDate) * chartScale
                  )
                  return (
                    <View
                      key={tick.date}
                      style={{
                        position: 'absolute',
                        left: Math.max(
                          0,
                          Math.min(chartWidth - labelWidth, tick.x - labelWidth / 2)
                        ),
                        width: labelWidth,
                        alignItems:
                          tick.x < labelWidth / 2
                            ? 'flex-start'
                            : tick.x > chartWidth - labelWidth / 2
                              ? 'flex-end'
                              : 'center',
                      }}
                    >
                      <UiText textRole="meta">{formatProgressionDate(tick.date, showYear)}</UiText>
                    </View>
                  )
                })}
              </View>
            ) : (
              <View
                className={`flex-row gap-field ${firstDate === lastDate ? 'justify-center' : 'justify-between'}`}
                style={{ paddingLeft: PLOT_INSET, paddingRight: yAxisLabelWidth + PLOT_INSET }}
              >
                {firstDate && (
                  <UiText textRole="meta">{formatProgressionDate(firstDate, showYear)}</UiText>
                )}
                {lastDate && lastDate !== firstDate && (
                  <UiText textRole="meta">{formatProgressionDate(lastDate, showYear)}</UiText>
                )}
              </View>
            )}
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
            {detail && data
              ? 'No progress recorded in this period.'
              : compactHome
                ? 'No history yet.'
                : 'No recorded progress yet. Complete a workout with this exercise to see your trend.'}
          </UiText>
        )}
      </View>
      {detail && data && (
        <View className="gap-field">
          <UiText textRole="sectionHeading" accessibilityRole="header">
            By session
          </UiText>
          <View className="rounded-card bg-surface px-card">
            {[...visiblePoints]
              .reverse()
              .filter((point) => point.workoutRecord)
              .map((point, index) => (
                <Pressable
                  key={`${point.workoutRecord?.id}-${index}`}
                  className={`min-h-16 flex-row items-center justify-between gap-field py-compact active:bg-raised ${index ? 'border-t border-divider' : ''}`}
                  accessibilityRole="button"
                  accessibilityLabel={`${point.workoutRecord?.name}, ${formatProgressionDate(point.date, true)}, ${point.value} ${axisUnitLabel}`}
                  onPress={() =>
                    point.workoutRecord &&
                    router.push({
                      pathname: '/(tabs)/(history)/record/[id]',
                      params: { id: point.workoutRecord.id },
                    })
                  }
                >
                  <View className="min-w-0 flex-1">
                    <UiText textRole="rowTitle">{point.workoutRecord?.name}</UiText>
                    <UiText textRole="rowSummary">{formatProgressionDate(point.date, true)}</UiText>
                  </View>
                  <UiText textRole="bodyEmphasis">
                    {point.value.toLocaleString()} {axisUnitLabel}
                  </UiText>
                  <ChevronRight size={18} color={colors.muted} aria-hidden />
                </Pressable>
              ))}
          </View>
          {!visiblePoints.some((point) => point.workoutRecord) && (
            <UiText textRole="caption">No linked workout records available for this period.</UiText>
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
  return start && end ? points.filter((point) => point.date >= start && point.date <= end) : []
}

export default ProgressionWidget
