import { Fragment, useState } from 'react'
import { Pressable, View } from 'react-native'
import Svg, { Path } from 'react-native-svg'
import { UiText } from '../../../components/ui/Controls'
import { ChevronDown, ChevronUp, Trophy } from '../../../components/ui/icons'
import { useCadenceColors } from '../../../components/ui/useCadenceColors'
import type { WorkoutRecordExercise } from '../../../types/api'
import { displayLoad, type LoadUnit } from '../../../utils/load'
import { formatSeconds, isCardioExerciseRecord } from '../../../utils/workoutUtils'
import type { SessionFinishCardModel } from '../sessionFinishCard'

const seal =
  Array.from({ length: 180 }, (_, i) => {
    const a = (i * Math.PI) / 90
    const r = 27 + 2 * Math.cos(10 * a)
    return (
      (i ? 'L' : 'M') + (30 + r * Math.cos(a)).toFixed(1) + ' ' + (30 + r * Math.sin(a)).toFixed(1)
    )
  }).join('') + 'Z'

function SetLine({ label, value }: { label: string; value: string }) {
  return (
    <View className="flex-row items-center justify-between gap-field py-1">
      <UiText textRole="caption" className="shrink">
        {label}
      </UiText>
      <UiText tabular textRole="bodyEmphasis">
        {value}
      </UiText>
    </View>
  )
}

function ExerciseResult({ exercise, unit }: { exercise: WorkoutRecordExercise; unit: LoadUnit }) {
  const [expanded, setExpanded] = useState(false)
  const colors = useCadenceColors()
  const timed = isCardioExerciseRecord(exercise)
  const rows = (timed ? exercise.durationSeconds : exercise.reps) ?? []
  const label = timed ? 'interval' : 'set'
  const Chevron = expanded ? ChevronUp : ChevronDown
  const result = (weight: number, reps: number) =>
    weight > 0
      ? `${displayLoad(weight, unit)} ${unit} × ${reps}`
      : `${reps} ${reps === 1 ? 'rep' : 'reps'}`
  return (
    <View className="border-b border-divider">
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        onPress={() => setExpanded(!expanded)}
        className="min-h-touch flex-row items-center gap-field py-2 active:bg-raised"
      >
        <UiText className="min-w-0 flex-1">{exercise.exerciseName}</UiText>
        <UiText textRole="caption">
          {rows.length} {label}
          {rows.length === 1 ? '' : 's'}
        </UiText>
        <Chevron size={16} color={colors.muted} aria-hidden />
      </Pressable>
      {expanded && (
        <View className="mb-2 rounded-control bg-background px-field py-2">
          {rows.map((value, i) => {
            const drops = exercise.stagedSets?.find((set) => set.setIndex === i)?.efforts
            const kind = exercise.warmupSetIndices?.includes(i)
              ? 'Warm-up'
              : exercise.amrapSetIndices?.includes(i)
                ? 'AMRAP'
                : 'Set'
            return (
              <Fragment key={i}>
                <SetLine
                  label={`${timed ? 'Interval' : kind} ${i + 1}`}
                  value={timed ? formatSeconds(value) : result(exercise.weight?.[i], value)}
                />
                {drops?.map((drop, k) => (
                  <SetLine
                    key={k}
                    label={`↳ Drop ${k + 1}`}
                    value={result(drop.weight, drop.reps)}
                  />
                ))}
              </Fragment>
            )
          })}
        </View>
      )}
    </View>
  )
}

export function WorkoutRecap({
  model,
  exercises,
  analysis,
}: {
  model: SessionFinishCardModel
  exercises: WorkoutRecordExercise[]
  analysis: { name: string; text: string }[]
}) {
  const colors = useCadenceColors()
  const metrics = [
    ['Duration', model.duration],
    ['Sets', String(model.totalSets)],
    ...(model.volume ? [['Volume', model.volume, model.unit]] : []),
  ]
  return (
    <View className="gap-field">
      <View className="flex-row items-center gap-3 pb-1">
        <Svg width={53} height={53} viewBox="0 0 60 60" aria-hidden>
          <Path d={seal} fill={colors.featured} />
          <Path
            d="M19 30l8 8 15-17"
            stroke={colors.onFeatured}
            strokeWidth={4}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        </Svg>
        <View className="min-w-0 flex-1 gap-1">
          <UiText textRole="sectionHeading" accessibilityRole="header">
            Workout complete
          </UiText>
          <UiText textRole="rowSummary">
            {[model.workoutTitle, model.dateLabel].filter(Boolean).join(' · ')}
          </UiText>
        </View>
      </View>
      <View className="flex-row items-center rounded-card bg-raised py-3">
        {metrics.map(([label, value, unit], i) => (
          <View
            key={label}
            className={`items-center px-1 ${i ? 'border-l border-divider' : ''}`}
            style={{ flex: unit ? 1.35 : i ? 0.76 : 1 }}
          >
            <UiText textRole="sectionHeading" tabular adjustsFontSizeToFit numberOfLines={1}>
              {value}
              {unit && <UiText textRole="bodyEmphasis"> {unit}</UiText>}
            </UiText>
            <UiText textRole="caption">{label}</UiText>
          </View>
        ))}
      </View>
      {analysis.length > 0 && (
        <View className="gap-field rounded-card bg-raised p-3">
          <UiText textRole="cardTitle" accessibilityRole="header">
            Coach · Session review
          </UiText>
          {analysis.map(({ name, text }, index) => (
            <View key={index} className="gap-1">
              <UiText textRole="bodyEmphasis">{name}</UiText>
              <UiText textRole="rowSummary">{text}</UiText>
            </View>
          ))}
        </View>
      )}
      {model.records.map((record) => (
        <View key={record.id} className="flex-row items-center gap-3 rounded-card bg-featured p-3">
          <Trophy size={22} color={colors.onFeatured} aria-hidden />
          <View className="min-w-0 flex-1">
            <UiText textRole="bodyEmphasis" style={{ color: colors.onFeatured }}>
              Personal record
            </UiText>
            <UiText textRole="featuredMeta">
              {record.name} · {record.kind}
            </UiText>
          </View>
          <View className="items-end">
            <UiText textRole="rowTitle" tabular style={{ color: colors.onFeatured }}>
              {record.value}
            </UiText>
            {record.delta && (
              <UiText textRole="featuredMeta" tabular>
                {record.delta}
              </UiText>
            )}
          </View>
        </View>
      ))}
      <View>
        <View className="flex-row items-center justify-between py-1">
          <UiText textRole="cardTitle" accessibilityRole="header">
            Exercises
          </UiText>
          <UiText textRole="caption">{exercises.length} completed</UiText>
        </View>
        {exercises.map((exercise, i) => (
          <ExerciseResult key={i} exercise={exercise} unit={model.unit} />
        ))}
      </View>
    </View>
  )
}
