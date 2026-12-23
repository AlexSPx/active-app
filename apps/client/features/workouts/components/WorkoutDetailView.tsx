import { displayLoad } from '../../../utils/load'
import { useSettingsStore } from '../../settings/stores/settingsStore'
import { useMemo, useState } from 'react'
import { Pressable, ScrollView, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Button, UiText } from '../../../components/ui/Controls'
import { ExerciseBadge } from '../../../components/ui/TrainingBadge'
import { LoadingSpinner } from '../../../components/ui/LoadingSpinner'
import { ErrorDisplay } from '../../../components/ui/ErrorDisplay'
import { exerciseCatalog } from '../../../lib/data/exercises'
import { MuscleHeatMap } from './MuscleHeatMap'
import { SupersetPlanCard } from './SupersetPlanCard'
import { groupSupersetItems } from '../supersets'
import { formatSeconds } from '../../../utils/workoutUtils'
import type { useWorkoutDetail } from '../hooks/useWorkoutDetail'

type WorkoutDetailExercise = ReturnType<typeof useWorkoutDetail>['exercises'][number]

const equipmentById = new Map(exerciseCatalog.map((item) => [item.id, item.equipment]))
const equipmentByName = new Map(exerciseCatalog.map((item) => [item.name, item.equipment]))

function formatEquipment(raw: string | null | undefined): string | null {
  if (!raw || raw === 'OTHER') return null
  if (raw === 'BODY_ONLY') return 'Bodyweight'
  return raw
    .replace(/[_-]/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (letter) => letter.toUpperCase())
}

function formatPlanPrescription(
  exercise: WorkoutDetailExercise,
  timed: boolean,
  setCount: number
): string {
  if (timed) {
    return `${setCount} ${setCount === 1 ? 'interval' : 'intervals'}`
  }
  const reps = exercise.reps ?? []
  if (!setCount) return '0 sets'
  const numericReps = reps.filter(
    (value): value is number => typeof value === 'number' && value > 0
  )
  if (!numericReps.length) {
    if (exercise.amrapSetIndices?.length) return `${setCount} × AMRAP`
    return `${setCount} ${setCount === 1 ? 'set' : 'sets'}`
  }
  const min = Math.min(...numericReps)
  const max = Math.max(...numericReps)
  return min === max ? `${setCount} × ${min}` : `${setCount} × ${min}–${max}`
}

function WorkoutExerciseRow({
  exercise,
  index,
  isLast,
}: {
  exercise: WorkoutDetailExercise
  index: number
  isLast: boolean
}) {
  const unit = useSettingsStore((s) => s.bodyWeightUnit)
  const [expanded, setExpanded] = useState(false)
  const exerciseName = exercise.exerciseTitle?.trim() || exercise.exerciseId.replace(/_/g, ' ')
  const durations = exercise.durationSeconds ?? []
  const timed =
    exercise.category === 'CARDIO' || exercise.coachPrescription?.sets[0]?.kind === 'timed'
  const setCount = timed
    ? durations.length
    : Math.max(exercise.reps?.length ?? 0, exercise.weight?.length ?? 0)
  const setLabel = `${setCount} ${timed ? (setCount === 1 ? 'interval' : 'intervals') : setCount === 1 ? 'set' : 'sets'}`
  const rawEquipment = equipmentById.get(exercise.exerciseId) ?? equipmentByName.get(exerciseName)
  const equipment = formatEquipment(rawEquipment)
  const muscles = [...new Set(exercise.primaryMuscles ?? [])]
    .map((muscle) =>
      muscle
        .replace(/[_-]/g, ' ')
        .toLowerCase()
        .replace(/\b\w/g, (letter) => letter.toUpperCase())
    )
    .join(' / ')
  const subtitle = equipment ?? (muscles || (timed ? 'Cardio' : 'Strength'))
  const prescription = formatPlanPrescription(exercise, timed, setCount)
  const accessibilityLabel = `${exerciseName}, ${setLabel}${subtitle ? `, ${subtitle}` : ''}`

  return (
    <View className={isLast ? '' : 'border-b border-divider'}>
      <Pressable
        className="min-h-[55px] flex-row items-center gap-3 py-[6px] active:bg-raised"
        onPress={() => setExpanded((value) => !value)}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityState={{ expanded }}
        accessibilityHint={expanded ? 'Hides saved targets' : 'Shows saved targets'}
      >
        <ExerciseBadge cardio={exercise.category === 'CARDIO'} equipment={rawEquipment} />
        <View className="min-w-0 flex-1 gap-[2px]">
          <UiText textRole="bodyEmphasis" selectable>
            {exerciseName}
          </UiText>
          <UiText textRole="caption">{subtitle}</UiText>
        </View>
        <UiText textRole="caption" tabular>
          {prescription}
        </UiText>
      </Pressable>
      {expanded && (
        <View className="mb-2 ml-[46px]">
          {exercise.coachPrescription?.guidance?.effort && (
            <UiText textRole="caption">
              Effort: {exercise.coachPrescription.guidance.effort.value}{' '}
              {exercise.coachPrescription.guidance.effort.kind === 'rpe'
                ? 'RPE'
                : 'reps in reserve'}
            </UiText>
          )}
          {exercise.coachPrescription?.guidance?.restSeconds !== undefined && (
            <UiText textRole="caption">
              Rest: {exercise.coachPrescription.guidance.restSeconds} seconds
            </UiText>
          )}
          {exercise.coachPrescription?.guidance?.progression && (
            <UiText textRole="caption">
              Progression: {exercise.coachPrescription.guidance.progression}
            </UiText>
          )}
          <View className="flex-row gap-field border-b border-divider py-compact">
            <UiText textRole="meta" className="w-8">
              Set
            </UiText>
            <UiText textRole="meta" className="flex-1">
              {timed ? 'Duration' : `Weight (${unit})`}
            </UiText>
            {!timed && (
              <UiText textRole="meta" className="flex-1">
                Reps
              </UiText>
            )}
          </View>
          {Array.from({ length: setCount }, (_, setIndex) => (
            <View
              key={`${exercise.exerciseId}-${index}-${setIndex}`}
              className="flex-row gap-field border-b border-divider py-compact"
            >
              <UiText textRole="meta" className="w-8">
                {setIndex + 1}
              </UiText>
              <UiText textRole="body" className="flex-1">
                {timed
                  ? formatSeconds(durations[setIndex])
                  : exercise.coachPrescription?.sets[setIndex]?.kind === 'strength' &&
                      exercise.coachPrescription.sets[setIndex].load.kind === 'bodyweight'
                    ? 'Bodyweight'
                    : exercise.weight?.[setIndex] != null
                      ? displayLoad(exercise.weight[setIndex], unit)
                      : '—'}
              </UiText>
              {!timed && (
                <UiText textRole="body" className="flex-1">
                  {exercise.amrapSetIndices?.includes(setIndex)
                    ? 'AMRAP'
                    : (exercise.reps?.[setIndex] ?? '—')}
                </UiText>
              )}
            </View>
          ))}
        </View>
      )}
    </View>
  )
}

export function WorkoutDetailView({
  workout,
  exercises,
  loading,
  error,
  totalSets,
  routineName,
  duplicateWorkout,
  goBack,
}: ReturnType<typeof useWorkoutDetail>) {
  const insets = useSafeAreaInsets()
  const restSeconds = useSettingsStore((s) => s.restTimerDefaultSeconds) ?? 90
  const primaryMuscles = useMemo(
    () => exercises.flatMap((exercise) => exercise.primaryMuscles ?? []),
    [exercises]
  )
  const secondaryMuscles = useMemo(
    () => exercises.flatMap((exercise) => exercise.secondaryMuscles ?? []),
    [exercises]
  )
  const displayBlocks = useMemo(() => groupSupersetItems(exercises), [exercises])
  return (
    <View className="flex-1 bg-background">
      {loading && !workout ? (
        <View className="flex-1 items-center justify-center gap-field p-page">
          <LoadingSpinner />
          <UiText textRole="bodyMuted">Loading workout…</UiText>
        </View>
      ) : !workout ? (
        <View className="flex-1 items-center justify-center gap-field p-page">
          <ErrorDisplay message={error || 'Workout not found'} />
          <Button variant="secondary" onPress={goBack}>
            Go back
          </Button>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={{ paddingBottom: insets.bottom }}
          className="flex-1"
          showsVerticalScrollIndicator={false}
          contentInsetAdjustmentBehavior="automatic"
        >
          <View className="w-full max-w-3xl self-center gap-field px-page pb-section pt-2">
            <View className="gap-compact">
              {!!routineName && (
                <UiText textRole="captionEmphasis" selectable>
                  {routineName}
                </UiText>
              )}
              <UiText textRole="sectionHeading" accessibilityRole="header" selectable>
                {workout.title}
              </UiText>
              {!!workout.notes?.trim() && (
                <UiText textRole="bodyMuted" selectable>
                  {workout.notes.trim()}
                </UiText>
              )}
            </View>

            <View className="my-1 flex-row items-center">
              <View className="flex-1 items-center border-r border-divider">
                <UiText textRole="cardTitle" tabular>
                  {exercises.length}
                </UiText>
                <UiText textRole="caption">
                  {exercises.length === 1 ? 'Exercise' : 'Exercises'}
                </UiText>
              </View>
              <View className="flex-1 items-center border-r border-divider">
                <UiText textRole="cardTitle" tabular>
                  {totalSets}
                </UiText>
                <UiText textRole="caption">{totalSets === 1 ? 'Set' : 'Sets'}</UiText>
              </View>
              <View className="flex-1 items-center">
                <UiText textRole="cardTitle" tabular>
                  {restSeconds}s
                </UiText>
                <UiText textRole="caption">Rest</UiText>
              </View>
            </View>

            <View>
              {displayBlocks.map((block, index) =>
                block.kind === 'superset' ? (
                  <SupersetPlanCard
                    key={block.groupId}
                    letter={block.letter}
                    label={block.label}
                    exercises={block.items}
                  />
                ) : (
                  <WorkoutExerciseRow
                    key={`${block.item.exerciseId}-${block.index}`}
                    exercise={block.item}
                    index={block.index}
                    isLast={index === displayBlocks.length - 1}
                  />
                )
              )}
              {!exercises.length && (
                <UiText textRole="bodyMuted">
                  No exercises in this workout yet. Edit it to add exercises.
                </UiText>
              )}
            </View>

            {(primaryMuscles.length > 0 || secondaryMuscles.length > 0) && (
              <View className="mt-4 gap-field">
                <UiText textRole="captionEmphasis" accessibilityRole="header">
                  Muscle groups
                </UiText>
                <MuscleHeatMap
                  primaryMuscles={primaryMuscles}
                  secondaryMuscles={secondaryMuscles}
                />
              </View>
            )}

            <Button
              variant="ghost"
              accessibilityLabel="Copy workout"
              onPress={duplicateWorkout}
              className="self-start px-0"
            >
              <UiText textRole="captionEmphasis">Copy workout</UiText>
            </Button>
          </View>
        </ScrollView>
      )}
    </View>
  )
}
