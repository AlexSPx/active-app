import { useRunningWorkoutStore } from '../../features/workout-session/stores/runningWorkoutStore'
import { ExerciseCollectionScreen } from '../../features/exercises/components/ExerciseCollectionScreen'
import { exerciseCatalogById } from '../../lib/data/exercises'
import { useSettingsStore } from '../../features/settings/stores/settingsStore'
import {
  ExerciseShortcuts,
  scopedExercises,
  type ExerciseScope,
} from '../../features/exercises/components/ExerciseShortcuts'
import { useState, useEffect, useMemo } from 'react'
import { View } from 'react-native'
import { Stack, useLocalSearchParams, useRouter } from 'expo-router'
import { Button, SegmentedSelection, TextField, UiText } from '../../components/ui/Controls'
import { Search } from '../../components/ui/icons'
import { useCadenceColors } from '../../components/ui/useCadenceColors'
import { useWorkoutStore, useEditWorkoutStore } from '../../features/workouts'
import { useExerciseSearch, ExerciseList } from '../../features/exercises'
import { toggleExerciseSelection } from '../../utils/workoutUtils'
import type { Exercise } from '../../types/workout'
import { useQueryClient } from '@tanstack/react-query'
import { useProfileQueryKeys } from '../../lib/hooks/useProfileQueryKeys'
import { BackHeaderButton } from '../../navigation/BackHeaderButton'

type CategoryFilter = 'All' | 'Strength' | 'Cardio'

const categoryOptions: { value: CategoryFilter; label: string }[] = [
  { value: 'All', label: 'All' },
  { value: 'Strength', label: 'Strength' },
  { value: 'Cardio', label: 'Cardio' },
]

export default function SearchExerciseScreen() {
  const { ctx } = useLocalSearchParams<{ ctx?: string }>()
  return ctx === 'session' ? <SessionExercisePicker /> : <TemplateExercisePicker />
}

function SessionExercisePicker() {
  const router = useRouter()
  const [start] = useState(() => useRunningWorkoutStore.getState().runningWorkout?.startTime)
  const [added, setAdded] = useState(false)
  const [unavailable, setUnavailable] = useState(false)
  return (
    <>
      <Stack.Screen options={{ title: 'Add exercise' }} />
      <View className="bg-background px-page pt-field">
        <UiText textRole="caption" accessibilityLiveRegion="polite">
          {unavailable
            ? 'This workout is no longer active.'
            : 'Just for this session. Your saved workout won’t change.'}
        </UiText>
      </View>
      <ExerciseCollectionScreen
        onAddToSession={(exercise) => {
          if (
            !start ||
            added ||
            !useRunningWorkoutStore.getState().appendExercises(start, [exercise])
          ) {
            setUnavailable(true)
            return false
          }
          setAdded(true)
          return true
        }}
        onSessionAdded={() => router.back()}
      />
    </>
  )
}

function TemplateExercisePicker() {
  const [scope, setScope] = useState<ExerciseScope>('All')
  const recent = useSettingsStore((s) => s.recentExercises)
  const favorites = useSettingsStore((s) => s.favoriteExercises)
  const remember = useSettingsStore((s) => s.rememberExercises)
  const router = useRouter()
  const colors = useCadenceColors()
  const { ctx, workoutName } = useLocalSearchParams<{ ctx?: string; workoutName?: string }>()
  const createStore = useWorkoutStore()
  const editStore = useEditWorkoutStore()
  const store = ctx === 'edit' ? editStore : createStore
  const [original] = useState(store.selectedExercises)
  const [pending, setPending] = useState(original)
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState<CategoryFilter>('All')
  const queryClient = useQueryClient()
  const ownerKeys = useProfileQueryKeys()
  const { exercises, loading, error, hasSearched, searchExercises, clearSearch } =
    useExerciseSearch(recent)

  useEffect(() => {
    const timer = setTimeout(() => {
      if (search.trim()) searchExercises(search)
      else clearSearch()
    }, 300)
    return () => clearTimeout(timer)
  }, [search, searchExercises, clearSearch])

  const selectedIds = useMemo(() => new Set(pending.map((exercise) => exercise.id)), [pending])
  const results = useMemo(() => {
    const ids = scope === 'Recent' ? recent : favorites
    const source = hasSearched
      ? exercises
      : scope === 'All'
        ? pending
        : ids.flatMap((id) => exerciseCatalogById.get(id) ?? [])
    return scopedExercises(source, scope, recent, favorites, hasSearched).filter(
      (exercise) =>
        category === 'All' || (category === 'Cardio') === (exercise.category === 'CARDIO')
    )
  }, [exercises, pending, hasSearched, category, scope, recent, favorites])
  const select = (exercise: Exercise) =>
    setPending((current) => toggleExerciseSelection(current, exercise, original))

  return (
    <View className="flex-1 bg-background">
      <Stack.Screen
        options={{
          title: '',
          headerBackTitle: 'Workout',
          headerBackVisible: false,
          headerLeft: () => <BackHeaderButton label="Workout" fallback="/(tabs)/(workouts)" />,
          headerRight: () => (
            <Button variant="ghost" density="compact" onPress={() => router.back()}>
              <UiText textRole="captionEmphasis">Cancel</UiText>
            </Button>
          ),
        }}
      />

      <View className="w-full max-w-3xl flex-1 self-center gap-compact px-page pt-compact">
        <View className="gap-compact">
          <UiText textRole="sectionHeading" accessibilityRole="header">
            Add exercises
          </UiText>
          <UiText textRole="bodyMuted">
            {workoutName ? `For ${workoutName}` : 'Choose exercises for your workout.'}
          </UiText>
        </View>

        <View className="justify-center">
          <TextField
            placeholder="Search exercises"
            accessibilityLabel="Search exercises"
            value={search}
            onChangeText={setSearch}
            returnKeyType="search"
            className="h-touch rounded-full border-transparent bg-surface pl-10"
          />
          <View pointerEvents="none" className="absolute left-field">
            <Search size={18} color={colors.muted} aria-hidden />
          </View>
        </View>

        <ExerciseShortcuts value={scope} onChange={setScope} />
        <SegmentedSelection<CategoryFilter>
          value={category}
          options={categoryOptions}
          accessibilityLabel="Filter exercises by category"
          onValueChange={setCategory}
        />

        <View className="flex-row items-center justify-between gap-field">
          <UiText textRole="caption" accessibilityLiveRegion="polite">
            {hasSearched ? `${results.length} results` : `${pending.length} selected`}
          </UiText>
          {pending.length > 0 && (
            <Button
              variant="ghost"
              density="compact"
              accessibilityLabel="Clear pending exercise selection"
              onPress={() => setPending([])}
            >
              <UiText textRole="captionEmphasis">Clear selection</UiText>
            </Button>
          )}
        </View>

        <ExerciseList
          exercises={results}
          loading={loading && hasSearched}
          error={error}
          selectedExerciseIds={selectedIds}
          onExerciseSelect={select}
          onRetry={() =>
            queryClient.invalidateQueries({ queryKey: ownerKeys.exercises.search(search.trim()) })
          }
          emptyMessage={
            scope === 'Favorites'
              ? 'Mark favorites in the exercise collection or change your filters.'
              : scope === 'Recent'
                ? 'No recent exercises match these filters.'
                : hasSearched
                  ? 'No exercises found. Try another name or category.'
                  : 'Search by name to find exercises. Your selections stay selected across searches.'
          }
        />
      </View>

      <View className="border-t border-divider px-page py-field">
        <View className="w-full max-w-3xl self-center gap-compact">
          <UiText textRole="caption" accessibilityLiveRegion="polite">
            {pending.length} selected across all categories and searches.
          </UiText>
          <Button
            accessibilityLabel={`Done, ${pending.length} selected`}
            onPress={() => {
              const added = pending.filter(
                (item) =>
                  exerciseCatalogById.has(item.id) && !original.some((old) => old.id === item.id)
              )
              if (added.length) remember(added.map((item) => item.id).reverse())
              store.setExercises(pending)
              router.back()
            }}
          >
            <UiText textRole="buttonOnAccent">Done · {pending.length} selected</UiText>
          </Button>
        </View>
      </View>
    </View>
  )
}
