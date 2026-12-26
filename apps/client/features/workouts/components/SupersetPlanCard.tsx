import { useState } from 'react'
import { Pressable, View } from 'react-native'
import { UiText } from '../../../components/ui/Controls'
import { ChevronDown, ChevronRight, Repeat, Timer } from '../../../components/ui/icons'
import { useCadenceColors } from '../../../components/ui/useCadenceColors'
import { displayLoad } from '../../../utils/load'
import { useSettingsStore } from '../../settings/stores/settingsStore'
import type { ApiWorkoutExercise } from '../../../types/api'
import { summarizeSupersetTarget } from '../supersets'

interface SupersetPlanCardProps {
  letter: string
  label: string
  exercises: [ApiWorkoutExercise, ApiWorkoutExercise]
}

function formatEquipmentOrMuscles(exercise: ApiWorkoutExercise): string {
  if (exercise.equipment && exercise.equipment !== 'OTHER') {
    return (
      exercise.equipment.charAt(0).toUpperCase() +
      exercise.equipment.slice(1).toLowerCase().replace(/_/g, ' ')
    )
  }
  return [...new Set(exercise.primaryMuscles ?? [])]
    .map((muscle) =>
      muscle
        .replace(/[_-]/g, ' ')
        .toLowerCase()
        .replace(/\b\w/g, (char) => char.toUpperCase())
    )
    .join(' / ')
}

export function SupersetPlanCard({ letter, label, exercises }: SupersetPlanCardProps) {
  const unit = useSettingsStore((s) => s.bodyWeightUnit) ?? 'kg'
  const restTimerEnabled = useSettingsStore((s) => s.restTimerEnabled) ?? true
  const restTimerDefaultSeconds = useSettingsStore((s) => s.restTimerDefaultSeconds) ?? 90
  const colors = useCadenceColors()
  const [expandedByIndex, setExpandedByIndex] = useState<[boolean, boolean]>([false, false])

  const rounds = Math.max(
    1,
    exercises[0].reps?.length ?? 0,
    exercises[0].weight?.length ?? 0,
    exercises[1].reps?.length ?? 0,
    exercises[1].weight?.length ?? 0
  )
  const restText =
    restTimerEnabled && restTimerDefaultSeconds > 0
      ? `${restTimerDefaultSeconds}s rest after each round`
      : 'Rest after each round'

  const toggle = (rowIndex: 0 | 1) => {
    setExpandedByIndex((prev) => (rowIndex === 0 ? [!prev[0], prev[1]] : [prev[0], !prev[1]]))
  }

  return (
    <View
      testID={`superset-plan-card-${letter}`}
      className="my-[6px] w-full min-w-0 rounded-[20px] bg-surface px-[10px] pb-[9px]"
    >
      <View className="min-h-[42px] flex-row items-center gap-[6px] px-1">
        <Repeat size={17} color={colors.accent} aria-hidden />
        <UiText textRole="captionEmphasis" className="flex-1">
          {label}
        </UiText>
        <UiText textRole="caption" tabular>
          {rounds} {rounds === 1 ? 'round' : 'rounds'}
        </UiText>
      </View>

      <View className="rounded-[13px] bg-background px-[10px]">
        {exercises.map((exercise, itemIdx) => {
          const rowIndex = itemIdx as 0 | 1
          const marker = `${letter}${rowIndex + 1}`
          const expanded = expandedByIndex[rowIndex]
          const exerciseName =
            exercise.exerciseTitle?.trim() || exercise.exerciseId.replace(/_/g, ' ')
          const subtitle = formatEquipmentOrMuscles(exercise)
          const targetSummary = summarizeSupersetTarget(exercise)
          const setCount = Math.max(exercise.reps?.length ?? 0, exercise.weight?.length ?? 0)

          return (
            <View
              key={`${exercise.exerciseId}-${rowIndex}`}
              className={rowIndex === 0 ? 'border-b border-divider' : undefined}
            >
              <Pressable
                className="min-h-[58px] flex-row items-center gap-[9px] py-2 active:bg-raised"
                onPress={() => toggle(rowIndex)}
                accessibilityRole="button"
                accessibilityLabel={`${marker} ${exerciseName}, ${rounds} ${rounds === 1 ? 'round' : 'rounds'}${targetSummary ? `, ${targetSummary}` : ''}${subtitle ? `, ${subtitle}` : ''}`}
                accessibilityState={{ expanded }}
                accessibilityHint={expanded ? 'Hides saved targets' : 'Shows saved targets'}
              >
                <View className="relative w-[30px] items-center justify-center self-stretch">
                  {rowIndex === 1 && (
                    <View
                      pointerEvents="none"
                      className="absolute top-0 h-[14px] w-[2px] bg-raised"
                    />
                  )}
                  <View className="size-[30px] items-center justify-center rounded-full bg-raised">
                    <UiText textRole="captionEmphasis" tabular>
                      {marker}
                    </UiText>
                  </View>
                  {rowIndex === 0 && (
                    <View
                      pointerEvents="none"
                      className="absolute bottom-0 h-[14px] w-[2px] bg-raised"
                    />
                  )}
                </View>

                <View className="min-w-0 flex-1 gap-[2px]">
                  <UiText textRole="bodyEmphasis" selectable>
                    {exerciseName}
                  </UiText>
                  {!!subtitle && <UiText textRole="meta">{subtitle}</UiText>}
                </View>

                {!!targetSummary && (
                  <UiText textRole="bodyEmphasis" tabular>
                    {targetSummary}
                  </UiText>
                )}
                {expanded ? (
                  <ChevronDown size={16} color={colors.muted} aria-hidden />
                ) : (
                  <ChevronRight size={16} color={colors.muted} aria-hidden />
                )}
              </Pressable>

              {expanded && setCount > 0 && (
                <View className="ml-[39px] pb-2">
                  <View className="flex-row gap-field border-b border-divider py-compact">
                    <UiText textRole="meta" className="w-12">
                      Round
                    </UiText>
                    <UiText textRole="meta" className="flex-1">
                      Weight ({unit})
                    </UiText>
                    <UiText textRole="meta" className="flex-1">
                      Reps
                    </UiText>
                  </View>
                  {Array.from({ length: setCount }, (_, setIndex) => (
                    <View
                      key={`${exercise.exerciseId}-plan-${setIndex}`}
                      className="flex-row gap-field border-b border-divider py-compact"
                    >
                      <UiText textRole="meta" tabular className="w-12">
                        {setIndex + 1}
                      </UiText>
                      <UiText textRole="body" tabular className="flex-1">
                        {exercise.weight?.[setIndex] != null
                          ? displayLoad(exercise.weight[setIndex], unit)
                          : '—'}
                      </UiText>
                      <UiText textRole="body" tabular className="flex-1">
                        {exercise.amrapSetIndices?.includes(setIndex)
                          ? 'AMRAP'
                          : (exercise.reps?.[setIndex] ?? '—')}
                      </UiText>
                    </View>
                  ))}
                </View>
              )}
            </View>
          )
        })}
      </View>

      <View className="flex-row items-center justify-center gap-[6px] pt-[9px]">
        <Timer size={14} color={colors.muted} aria-hidden />
        <UiText textRole="caption">{restText}</UiText>
      </View>
    </View>
  )
}
