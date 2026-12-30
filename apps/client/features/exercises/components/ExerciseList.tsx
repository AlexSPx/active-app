import { CardActions } from '../../../components/ui/CardActions'
import { memo, useCallback } from 'react'
import { FlashList } from '@shopify/flash-list'
import { Pressable, View } from 'react-native'
import { UiText } from '../../../components/ui/Controls'
import { Check, Plus } from '../../../components/ui/icons'
import { useCadenceColors } from '../../../components/ui/useCadenceColors'
import { LoadingSpinner } from '../../../components/ui/LoadingSpinner'
import { ErrorDisplay } from '../../../components/ui/ErrorDisplay'
import type { Exercise } from '../../../types/workout'

interface ExerciseListProps {
  exercises: Exercise[]
  loading: boolean
  error: string | null
  onExerciseSelect: (exercise: Exercise) => void
  onRetry?: () => void
  emptyMessage?: string
  selectedExerciseIds?: Set<string>
}

const EMPTY_SELECTION: Set<string> = new Set()

export const ExerciseList = memo(function ExerciseList({
  exercises,
  loading,
  error,
  onExerciseSelect,
  onRetry,
  emptyMessage = 'No exercises found',
  selectedExerciseIds = EMPTY_SELECTION,
}: ExerciseListProps) {
  const renderExercise = useCallback(
    ({ item: exercise }: { item: Exercise }) => (
      <ExerciseRow
        exercise={exercise}
        onSelect={onExerciseSelect}
        isSelected={selectedExerciseIds.has(exercise.id)}
      />
    ),
    [onExerciseSelect, selectedExerciseIds]
  )
  const keyExtractor = useCallback((item: Exercise) => item.id, [])

  if (loading) return <LoadingSpinner text="Loading exercises…" />
  if (error) return <ErrorDisplay message={error} onRetry={onRetry} />
  if (exercises.length === 0) {
    return (
      <View className="gap-compact p-field" accessibilityLiveRegion="polite">
        <UiText textRole="bodyMuted">{emptyMessage}</UiText>
      </View>
    )
  }

  return (
    <View className="flex-1">
      <FlashList
        style={{ flex: 1 }}
        data={exercises}
        renderItem={renderExercise}
        keyExtractor={keyExtractor}
        showsVerticalScrollIndicator={false}
        getItemType={() => 'exercise'}
        extraData={selectedExerciseIds}
      />
    </View>
  )
})

interface ExerciseRowProps {
  exercise: Exercise
  onSelect: (exercise: Exercise) => void
  isSelected: boolean
}

const ExerciseRow = memo(function ExerciseRow({
  exercise,
  onSelect,
  isSelected,
}: ExerciseRowProps) {
  const colors = useCadenceColors()
  const muscle = exercise.primaryMuscles[0] || 'Other'
  const selection = { label: isSelected ? 'Deselect' : 'Select', onPress: () => onSelect(exercise) }
  const row = (
    <View className="border-b border-divider py-[4px]">
      <Pressable
        className={`min-h-[52px] flex-row items-center justify-between gap-field rounded-control px-2 py-[6px] active:bg-raised ${isSelected ? 'bg-surface' : ''}`}
        onPress={selection.onPress}
        accessibilityRole="checkbox"
        accessibilityLabel={`${exercise.name}, ${muscle}${exercise.equipment ? `, equipment: ${exercise.equipment}` : ''}`}
        accessibilityState={{ checked: isSelected }}
      >
        <View className="min-w-0 flex-1">
          <UiText textRole="bodyEmphasis">{exercise.name}</UiText>
          <UiText textRole={isSelected ? 'captionEmphasis' : 'caption'}>
            {muscle}
            {exercise.equipment ? ` · ${exercise.equipment}` : ''}
          </UiText>
        </View>
        <View
          className={`h-7 w-7 items-center justify-center rounded-full border ${isSelected ? 'border-accent bg-accent' : 'border-divider bg-surface'}`}
          accessible={false}
          importantForAccessibility="no"
        >
          {isSelected ? (
            <Check size={18} color={colors.onAccent} aria-hidden />
          ) : (
            <Plus size={18} color={colors.muted} aria-hidden />
          )}
        </View>
      </Pressable>
    </View>
  )
  return (
    <CardActions
      id={exercise.id}
      title={exercise.name}
      subtitle={[exercise.primaryMuscles.join(', ') || muscle, exercise.equipment]
        .filter(Boolean)
        .join(' · ')}
      detail={exercise.secondaryMuscles?.join(', ')}
      actions={[selection]}
      swipeActions={[selection]}
    >
      {row}
    </CardActions>
  )
})
