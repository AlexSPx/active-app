import { useRouter } from 'expo-router'
import { useSettingsStore } from '../../settings/stores/settingsStore'
import { scopedExercises, type ExerciseScope } from './ExerciseShortcuts'
import { FlashList, type FlashListRef } from '@shopify/flash-list'
import { memo, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { Keyboard, Linking, Pressable, ScrollView, View, type ViewInstance } from 'react-native'
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
} from 'react-native-reanimated'
import { Button, IconButton, TextField, UiText } from '../../../components/ui/Controls'
import { Check, ChevronDown, Heart, X } from '../../../components/ui/icons'
import { CadenceOverlay } from '../../../components/ui/CadenceOverlay'
import { useCadenceColors } from '../../../components/ui/useCadenceColors'
import { useTabContentInset } from '../../../navigation/TabContentInset'
import type { ApiExercise } from '../../../types/api'
import { haptics } from '../../../utils/haptics'
import {
  collection,
  equipmentOptions,
  exerciseLabel,
  filterCollection,
  muscleGroups,
} from '../collection'
import { ExerciseDemo, preloadExerciseDemo } from './ExerciseDemo'
import { MuscleAtlas } from './MuscleAtlas'

const EMPTY_FAVORITES: string[] = []

const ExerciseRow = memo(function ExerciseRow({
  exercise,
  isFirst,
  isLast,
  favorite,
  onFavorite,
  onSelect,
}: {
  exercise: ApiExercise
  isFirst: boolean
  isLast: boolean
  favorite: boolean
  onFavorite: (id: string) => void
  onSelect: (exercise: ApiExercise, node: ViewInstance | null) => void
}) {
  const colors = useCadenceColors()
  const reducedMotion = useReducedMotion()
  const rowRef = useRef<ViewInstance>(null)
  const heartScale = useSharedValue(1)
  const prevFavoriteRef = useRef(favorite)
  const prevExerciseIdRef = useRef(exercise.id)

  useEffect(() => {
    const toggledOn =
      prevExerciseIdRef.current === exercise.id && !prevFavoriteRef.current && favorite
    prevFavoriteRef.current = favorite
    prevExerciseIdRef.current = exercise.id
    if (toggledOn && !reducedMotion) {
      heartScale.value = withSequence(
        withSpring(1.25, { damping: 12, stiffness: 450, mass: 0.6 }),
        withSpring(1, { damping: 14, stiffness: 320, mass: 0.7 })
      )
    }
  }, [exercise.id, favorite, heartScale, reducedMotion])

  const heartAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: heartScale.value }],
  }))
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
    return exercise.equipment ? `${primary} · ${exerciseLabel(exercise.equipment)}` : primary
  }, [exercise])

  return (
    <View
      className={`min-h-[72px] flex-row items-center bg-surface pl-card pr-2 ${isFirst ? 'rounded-t-[22px]' : ''} ${isLast ? 'rounded-b-[22px]' : ''}`}
    >
      {!isFirst && (
        <View
          pointerEvents="none"
          className="absolute left-card right-card top-0 h-px bg-divider"
        />
      )}
      <Pressable
        ref={rowRef}
        accessibilityRole="button"
        className="min-h-[72px] min-w-0 flex-1 justify-center gap-[3px] rounded-control border border-transparent py-field active:bg-raised focus:border-accent"
        accessibilityLabel={accessibilityLabel}
        onPress={() => onSelect(exercise, rowRef.current)}
      >
        <UiText textRole="rowTitle">{exercise.name}</UiText>
        <UiText textRole="rowSummary">{subtitle}</UiText>
      </Pressable>
      <IconButton
        variant="ghost"
        accessibilityRole="checkbox"
        accessibilityLabel={`Favorite ${exercise.name}`}
        accessibilityState={{ checked: favorite }}
        onPress={() => onFavorite(exercise.id)}
      >
        <Animated.View style={heartAnimatedStyle}>
          <Heart
            size={20}
            color={favorite ? colors.destructive : colors.foreground}
            fill={favorite ? colors.destructive : 'none'}
            aria-hidden
          />
        </Animated.View>
      </IconButton>
    </View>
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
  const [muscleOpen, setMuscleOpen] = useState(false)
  const muscleRef = useRef<ViewInstance>(null)
  const [selected, setSelected] = useState<ApiExercise | null>(null)
  const [detailOpen, setDetailOpen] = useState(false)
  const filterRef = useRef<ViewInstance>(null)
  const exerciseRef = useRef<ViewInstance | null>(null)
  const listRef = useRef<FlashListRef<ApiExercise>>(null)
  const favoriteSet = useMemo(() => new Set(favorites), [favorites])
  const scopedFavorites = scope === 'Favorites' ? favorites : EMPTY_FAVORITES
  const results = useMemo(
    () =>
      scopedExercises(
        filterCollection({ search: deferredSearch, muscles: muscles.muscles, equipment, recent }),
        scope,
        recent,
        scopedFavorites,
        !!deferredSearch.trim()
      ),
    [deferredSearch, muscles, equipment, recent, scopedFavorites, scope]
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

  const handleToggleFavorite = useCallback(
    (id: string) => {
      haptics.selection()
      toggleFavorite(id)
    },
    [toggleFavorite]
  )

  const renderItem = useCallback(
    ({ item, index }: { item: ApiExercise; index: number }) => (
      <ExerciseRow
        exercise={item}
        isFirst={index === 0}
        isLast={index === results.length - 1}
        favorite={favoriteSet.has(item.id)}
        onFavorite={handleToggleFavorite}
        onSelect={handleSelect}
      />
    ),
    [results.length, favoriteSet, handleToggleFavorite, handleSelect]
  )

  return (
    <View className="flex-1 bg-background">
      <View className="w-full max-w-3xl flex-1 self-center">
        <View className="gap-field px-page pb-compact pt-field">
          <View className="gap-[6px]">
            <UiText textRole="rowSummary">Find an exercise</UiText>
            <View className="justify-center">
              <TextField
                value={search}
                onChangeText={setSearch}
                accessibilityLabel="Search exercise collection"
                placeholder="Name, muscle or equipment"
                returnKeyType="search"
                autoCorrect={false}
                onSubmitEditing={() => Keyboard.dismiss()}
                className="pr-11"
                backgroundTone="background"
              />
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
          </View>
          <View className="flex-row items-stretch gap-[10px]">
            <Button
              ref={filterRef}
              variant="surface"
              shape="control"
              className="min-h-action min-w-0 flex-1 flex-row justify-between gap-compact"
              onPress={() => {
                Keyboard.dismiss()
                setFilterOpen(true)
              }}
              accessibilityLabel={`Filter equipment: ${equipment ? exerciseLabel(equipment) : 'All equipment'}`}
            >
              <UiText textRole="rowTitle" className="shrink">
                {equipment ? exerciseLabel(equipment) : 'All equipment'}
              </UiText>
              <ChevronDown size={16} color={colors.accent} aria-hidden />
            </Button>
            <Button
              variant={scope === 'Favorites' ? 'primary' : 'secondary'}
              className="min-h-action flex-row gap-2"
              accessibilityRole="checkbox"
              accessibilityState={{ checked: scope === 'Favorites' }}
              accessibilityLabel="Saved exercises"
              onPress={() => setScope(scope === 'Favorites' ? 'All' : 'Favorites')}
            >
              <Heart
                size={19}
                color={scope === 'Favorites' ? colors.onAccent : colors.onSecondaryContainer}
                aria-hidden
              />
              <UiText
                textRole={scope === 'Favorites' ? 'buttonOnAccent' : 'captionOnSecondary'}
                style={{ fontSize: 14 }}
              >
                Saved
              </UiText>
            </Button>
          </View>
          <View className="flex-row flex-wrap items-center justify-between gap-compact">
            <UiText textRole="rowSummary" accessibilityLiveRegion="polite">
              {results.length} of {collection.length}
            </UiText>
            <Button
              ref={muscleRef}
              variant="ghost"
              density="compact"
              className="flex-row gap-compact"
              accessibilityLabel={`Primary muscle: ${muscles.label}`}
              onPress={() => {
                Keyboard.dismiss()
                setMuscleOpen(true)
              }}
            >
              <UiText textRole="captionEmphasis">{muscles.label}</UiText>
              <ChevronDown size={14} color={colors.accent} aria-hidden />
            </Button>
            <Button
              variant={scope === 'Recent' ? 'selected' : 'ghost'}
              density="compact"
              accessibilityRole="checkbox"
              accessibilityState={{ checked: scope === 'Recent' }}
              accessibilityLabel="Recent exercises"
              onPress={() => setScope(scope === 'Recent' ? 'All' : 'Recent')}
            >
              <UiText textRole="captionEmphasis">Recent</UiText>
            </Button>
            {filtering && (
              <Button
                variant="ghost"
                density="compact"
                accessibilityLabel="Clear all filters"
                onPress={reset}
              >
                <UiText textRole="captionEmphasis">Clear</UiText>
              </Button>
            )}
          </View>
        </View>

        <CadenceOverlay
          open={muscleOpen}
          onOpenChange={setMuscleOpen}
          title="Primary muscle"
          snapPoints={[70]}
          returnFocusRef={muscleRef}
        >
          <ScrollView showsVerticalScrollIndicator={false}>
            {muscleGroups.map((group) => (
              <Button
                key={group.label}
                variant="ghost"
                density="card"
                accessibilityRole="radio"
                accessibilityState={{ checked: muscles.label === group.label }}
                onPress={() => {
                  setMuscles(group)
                  setMuscleOpen(false)
                }}
              >
                <View className="w-full flex-row items-center justify-between gap-field">
                  <UiText textRole="bodyEmphasis">{group.label}</UiText>
                  {muscles.label === group.label && (
                    <Check size={20} color={colors.accent} aria-hidden />
                  )}
                </View>
              </Button>
            ))}
          </ScrollView>
        </CadenceOverlay>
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
                  ? 'Tap a heart to save an exercise, or clear filters.'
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
                <Button variant="secondary" onPress={() => handleToggleFavorite(selected.id)}>
                  <UiText textRole="bodyEmphasis">
                    {favoriteSet.has(selected.id) ? 'Remove favorite' : 'Favorite'}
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
