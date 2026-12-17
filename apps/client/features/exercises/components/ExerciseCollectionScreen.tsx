import { useRouter } from 'expo-router'
import { useSettingsStore } from '../../settings/stores/settingsStore'
import { ExerciseShortcuts, scopedExercises, type ExerciseScope } from './ExerciseShortcuts'
import { FlashList, type FlashListRef } from '@shopify/flash-list'
import { memo, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { Keyboard, Linking, Pressable, ScrollView, View, type ViewInstance } from 'react-native'
import { Button, IconButton, TextField, UiText } from '../../../components/ui/Controls'
import { Check, ChevronDown, ChevronRight, Search, X } from '../../../components/ui/icons'
import { CadenceOverlay } from '../../../components/ui/CadenceOverlay'
import { useCadenceColors } from '../../../components/ui/useCadenceColors'
import { useTabContentInset } from '../../../navigation/TabContentInset'
import type { ApiExercise } from '../../../types/api'
import { equipmentOptions, exerciseLabel, filterCollection, muscleGroups } from '../collection'
import { ExerciseDemo, preloadExerciseDemo } from './ExerciseDemo'
import { MuscleAtlas } from './MuscleAtlas'

const ExerciseRow = memo(function ExerciseRow({
  exercise,
  isFirst,
  isLast,
  chevronColor,
  onSelect,
}: {
  exercise: ApiExercise
  isFirst: boolean
  isLast: boolean
  chevronColor: string
  onSelect: (exercise: ApiExercise, node: ViewInstance | null) => void
}) {
  const rowRef = useRef<ViewInstance>(null)
  const accessibilityLabel = useMemo(
    () =>
      [
        `View ${exercise.name}`,
        ...new Set([...exercise.primaryMuscles, ...exercise.secondaryMuscles]),
      ].join(', '),
    [exercise]
  )
  const subtitle = useMemo(() => {
    const primary =
      exercise.primaryMuscles.map(exerciseLabel).join(', ') || exerciseLabel(exercise.category)
    return exercise.equipment ? `${primary} / ${exerciseLabel(exercise.equipment)}` : primary
  }, [exercise])

  return (
    <Pressable
      ref={rowRef}
      accessibilityRole="button"
      className={`mb-0.5 min-h-16 justify-center border border-transparent bg-surface px-card py-field active:bg-raised focus:border-accent ${isFirst ? 'rounded-t-3xl' : 'rounded-t-sm'} ${isLast ? 'rounded-b-3xl' : 'rounded-b-sm'}`}
      accessibilityLabel={accessibilityLabel}
      onPress={() => onSelect(exercise, rowRef.current)}
    >
      <View className="w-full flex-row items-center gap-field">
        <View className="min-w-0 flex-1 gap-0.5">
          <UiText textRole="cardTitle">{exercise.name}</UiText>
          <UiText textRole="caption">{subtitle}</UiText>
        </View>
        <View className="h-8 w-8 items-center justify-center rounded-full bg-secondary-container">
          <ChevronRight size={18} color={chevronColor} aria-hidden />
        </View>
      </View>
    </Pressable>
  )
})

const keyExtractor = (exercise: ApiExercise) => exercise.id

export function ExerciseCollectionScreen({
  onAddToSession,
  onSessionAdded,
}: {
  onAddToSession?: (exercise: ApiExercise) => boolean
  onSessionAdded?: () => void
} = {}) {
  const returning = useRef(false)
  const router = useRouter()
  const [scope, setScope] = useState<ExerciseScope>('All')
  const recent = useSettingsStore((s) => s.recentExercises)
  const favorites = useSettingsStore((s) => s.favoriteExercises)
  const toggleFavorite = useSettingsStore((s) => s.toggleFavorite)
  const remember = useSettingsStore((s) => s.rememberExercises)
  const colors = useCadenceColors()
  const bottomInset = useTabContentInset()
  const [search, setSearch] = useState('')
  const deferredSearch = useDeferredValue(search)
  const [muscles, setMuscles] = useState(muscleGroups[0])
  const [equipment, setEquipment] = useState<string | null>(null)
  const [filterOpen, setFilterOpen] = useState(false)
  const [selected, setSelected] = useState<ApiExercise | null>(null)
  const [detailOpen, setDetailOpen] = useState(false)
  const filterRef = useRef<ViewInstance>(null)
  const exerciseRef = useRef<ViewInstance | null>(null)
  const listRef = useRef<FlashListRef<ApiExercise>>(null)
  const results = useMemo(
    () =>
      scopedExercises(
        filterCollection({ search: deferredSearch, muscles: muscles.muscles, equipment, recent }),
        scope,
        recent,
        favorites,
        !!deferredSearch.trim()
      ),
    [deferredSearch, muscles, equipment, recent, favorites, scope]
  )
  useEffect(() => {
    void preloadExerciseDemo()
  }, [])

  const filtering =
    scope !== 'All' || !!search.trim() || muscles.muscles.length > 0 || equipment !== null
  const reset = useCallback(() => {
    setScope('All')
    setSearch('')
    setMuscles(muscleGroups[0])
    setEquipment(null)
    listRef.current?.scrollToOffset({ offset: 0, animated: false })
  }, [])

  const handleSelect = useCallback((item: ApiExercise, node: ViewInstance | null) => {
    exerciseRef.current = node
    Keyboard.dismiss()
    setSelected(item)
    setDetailOpen(true)
  }, [])

  const renderItem = useCallback(
    ({ item, index }: { item: ApiExercise; index: number }) => (
      <ExerciseRow
        exercise={item}
        isFirst={index === 0}
        isLast={index === results.length - 1}
        chevronColor={colors.onSecondaryContainer}
        onSelect={handleSelect}
      />
    ),
    [results.length, colors.onSecondaryContainer, handleSelect]
  )

  return (
    <View className="flex-1 bg-background">
      <View className="w-full max-w-3xl flex-1 self-center">
        <View className="gap-field px-page pb-compact pt-field">
          <View className="justify-center">
            <TextField
              value={search}
              onChangeText={setSearch}
              accessibilityLabel="Search exercise collection"
              placeholder="Search exercises, muscles, equipment"
              returnKeyType="search"
              autoCorrect={false}
              onSubmitEditing={() => Keyboard.dismiss()}
              className="pl-10 pr-11"
              backgroundTone="background"
            />
            <View pointerEvents="none" className="absolute left-3">
              <Search size={18} color={colors.muted} aria-hidden />
            </View>
            {!!search && (
              <IconButton
                variant="ghost"
                className="absolute right-0"
                accessibilityLabel="Clear search"
                onPress={() => setSearch('')}
              >
                <X size={17} color={colors.muted} />
              </IconButton>
            )}
          </View>

          <ExerciseShortcuts value={scope} onChange={setScope} />
          <ScrollView
            horizontal
            accessibilityRole="radiogroup"
            accessibilityLabel="Filter by primary muscle"
            showsHorizontalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ gap: 8 }}
          >
            {muscleGroups.map((group) => {
              const active = group.label === muscles.label
              return (
                <Pressable
                  key={group.label}
                  accessibilityRole="radio"
                  accessibilityLabel={group.label}
                  accessibilityState={{ checked: active }}
                  onPress={() => setMuscles(group)}
                  className={`min-h-touch items-center justify-center rounded-full px-card active:opacity-80 focus:border-2 focus:border-accent ${active ? 'bg-accent' : 'bg-raised'}`}
                >
                  <UiText textRole={active ? 'buttonOnAccent' : 'bodyEmphasis'}>
                    {group.label}
                  </UiText>
                </Pressable>
              )
            })}
          </ScrollView>

          <View className="flex-row flex-wrap items-center justify-between gap-compact pt-compact">
            <View className="flex-1 flex-row flex-wrap items-baseline gap-2">
              <UiText textRole="bodyEmphasis" accessibilityRole="header">
                {filtering ? 'Matching exercises' : 'All exercises'}
              </UiText>
              <UiText textRole="caption" accessibilityLiveRegion="polite">
                {results.length}
              </UiText>
            </View>
            <Button
              ref={filterRef}
              variant="ghost"
              density="compact"
              onPress={() => {
                Keyboard.dismiss()
                setFilterOpen(true)
              }}
              accessibilityLabel={`Filter equipment: ${equipment ? exerciseLabel(equipment) : 'All equipment'}`}
              className="flex-row gap-compact"
            >
              <UiText textRole="captionEmphasis">
                {equipment ? exerciseLabel(equipment) : 'Equipment'}
              </UiText>
              <ChevronDown size={14} color={colors.accent} aria-hidden />
            </Button>
          </View>
        </View>

        <FlashList
          ref={listRef}
          style={{ flex: 1 }}
          data={results}
          keyExtractor={keyExtractor}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: bottomInset }}
          renderItem={renderItem}
          ListEmptyComponent={
            <View className="gap-field py-section">
              <UiText textRole="cardTitle">No matching movements.</UiText>
              <UiText textRole="bodyMuted">
                {scope === 'Favorites'
                  ? 'Mark favorites in exercise details, or clear filters.'
                  : scope === 'Recent'
                    ? 'Exercises added to a workout draft appear here. Try clearing filters.'
                    : 'Try a different name, or clear your filters to explore the collection.'}
              </UiText>
              <Button variant="secondary" className="self-start" onPress={reset}>
                Clear search and filters
              </Button>
            </View>
          }
        />
      </View>

      <CadenceOverlay
        open={filterOpen}
        onOpenChange={setFilterOpen}
        title="Equipment"
        snapPoints={[70]}
        returnFocusRef={filterRef}
      >
        <ScrollView showsVerticalScrollIndicator={false}>
          {[
            { value: null, label: 'All equipment' },
            ...equipmentOptions.map((value) => ({ value, label: exerciseLabel(value) })),
          ].map((option) => (
            <Button
              key={option.value ?? 'all'}
              variant="ghost"
              density="card"
              className="mb-compact"
              accessibilityRole="radio"
              accessibilityState={{ checked: equipment === option.value }}
              onPress={() => {
                setEquipment(option.value)
                setFilterOpen(false)
              }}
            >
              <View className="w-full flex-row items-center justify-between gap-field">
                <UiText textRole="bodyEmphasis">{option.label}</UiText>
                {equipment === option.value && (
                  <Check size={20} color={colors.accent} aria-hidden />
                )}
              </View>
            </Button>
          ))}
        </ScrollView>
      </CadenceOverlay>

      <CadenceOverlay
        open={detailOpen}
        onOpenChange={setDetailOpen}
        onClosed={() => {
          setSelected(null)
          if (returning.current) {
            returning.current = false
            onSessionAdded?.()
          }
        }}
        title="Exercise details"
        snapPoints={[88]}
        returnFocusRef={exerciseRef}
      >
        {selected && (
          <>
            <View className="flex-row items-start gap-field">
              <UiText textRole="screenTitle" className="flex-1" accessibilityRole="header">
                {selected.name}
              </UiText>
              <IconButton
                variant="secondary"
                accessibilityLabel="Close exercise details"
                onPress={() => setDetailOpen(false)}
              >
                <X size={20} />
              </IconButton>
            </View>
            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ gap: 24, paddingBottom: 16 }}
            >
              <View className="flex-row flex-wrap gap-2">
                <Button
                  onPress={() => {
                    if (onAddToSession) {
                      if (returning.current) return
                      returning.current = onAddToSession(selected)
                      if (returning.current) remember([selected.id])
                      setDetailOpen(false)
                      return
                    }
                    remember([selected.id])
                    setDetailOpen(false)
                    router.push({ pathname: '/workouts/new', params: { exerciseId: selected.id } })
                  }}
                >
                  <UiText textRole="buttonOnAccent">
                    {onAddToSession ? 'Add to this session' : 'Add to new workout'}
                  </UiText>
                </Button>
                <Button variant="secondary" onPress={() => toggleFavorite(selected.id)}>
                  <UiText textRole="bodyEmphasis">
                    {favorites.includes(selected.id) ? 'Remove favorite' : 'Favorite'}
                  </UiText>
                </Button>
              </View>
              <View className="flex-row flex-wrap gap-2">
                {[
                  exerciseLabel(selected.level),
                  exerciseLabel(selected.category),
                  ...(selected.equipment ? [exerciseLabel(selected.equipment)] : []),
                ].map((label) => (
                  <View key={label} className="rounded-full bg-raised px-field py-compact">
                    <UiText textRole="caption">{label}</UiText>
                  </View>
                ))}
              </View>
              <View
                className="h-[248px] items-stretch justify-center overflow-hidden rounded-card bg-raised"
                pointerEvents="none"
              >
                <ExerciseDemo exerciseId={selected.id} exerciseName={selected.name} />
              </View>
              <View className="flex-row items-center gap-field rounded-card bg-raised p-card">
                <View className="min-w-0 flex-1 gap-field">
                  <View className="gap-compact">
                    <UiText textRole="captionEmphasis">Primary muscles</UiText>
                    <UiText>
                      {selected.primaryMuscles.map(exerciseLabel).join(', ') || 'None listed'}
                    </UiText>
                  </View>
                  {selected.secondaryMuscles.length > 0 && (
                    <View className="gap-compact">
                      <UiText textRole="caption">Also works</UiText>
                      <UiText textRole="bodyMuted">
                        {selected.secondaryMuscles.map(exerciseLabel).join(', ')}
                      </UiText>
                    </View>
                  )}
                </View>
                <MuscleAtlas muscles={selected.primaryMuscles} />
              </View>
              <View className="gap-card">
                <UiText textRole="cardTitle" accessibilityRole="header">
                  How to do it
                </UiText>
                {selected.instructions.length ? (
                  selected.instructions.map((instruction, index) => (
                    <View key={`${selected.id}-${index}`} className="flex-row gap-field">
                      <View className="h-7 w-7 items-center justify-center rounded-full bg-raised">
                        <UiText textRole="captionEmphasis">{index + 1}</UiText>
                      </View>
                      <UiText className="flex-1">{instruction}</UiText>
                    </View>
                  ))
                ) : (
                  <UiText textRole="bodyMuted">
                    Instructions aren’t available for this movement yet.
                  </UiText>
                )}
              </View>
              <UiText textRole="caption">
                Anatomy adapted from{' '}
                <UiText
                  textRole="captionEmphasis"
                  accessibilityRole="link"
                  onPress={() => void Linking.openURL('https://github.com/Charleeh/ecorche')}
                >
                  Écorché by Charleeh
                </UiText>
                , BodyParts3D © DBCLS, and Z-Anatomy by Gauthier Kervyn. Head by USC ICT. Hands and
                feet by MakeHuman.{' '}
                <UiText
                  textRole="captionEmphasis"
                  accessibilityRole="link"
                  onPress={() =>
                    void Linking.openURL('https://creativecommons.org/licenses/by-sa/4.0/')
                  }
                >
                  CC BY-SA 4.0
                </UiText>
              </UiText>
            </ScrollView>
          </>
        )}
      </CadenceOverlay>
    </View>
  )
}
