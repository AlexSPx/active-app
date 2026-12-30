import { CardActions } from '../../../components/ui/CardActions'
import type { SearchBarCommands } from 'react-native-screens'
import { Stack, useRouter } from 'expo-router'
import { useSettingsStore } from '../../settings/stores/settingsStore'
import { ExerciseShortcuts, scopedExercises, type ExerciseScope } from './ExerciseShortcuts'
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
import {
  BicepsFlexed,
  Check,
  Search,
  SlidersHorizontal,
  Star,
  X,
} from '../../../components/ui/icons'
import { ExerciseBadge } from '../../../components/ui/TrainingBadge'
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

const DEMO_HEIGHT = 220
const EMPTY_FAVORITES: string[] = []

const ExerciseRow = memo(function ExerciseRow({
  exercise,
  isLast,
  favorite,
  onFavorite,
  onSelect,
}: {
  exercise: ApiExercise
  isLast: boolean
  favorite: boolean
  onFavorite: (id: string) => void
  onSelect: (exercise: ApiExercise, node: ViewInstance | null) => void
}) {
  const colors = useCadenceColors()
  const reducedMotion = useReducedMotion()
  const rowRef = useRef<ViewInstance>(null)
  const starScale = useSharedValue(1)
  const prevFavoriteRef = useRef(favorite)
  const prevExerciseIdRef = useRef(exercise.id)

  useEffect(() => {
    const toggledOn =
      prevExerciseIdRef.current === exercise.id && !prevFavoriteRef.current && favorite
    prevFavoriteRef.current = favorite
    prevExerciseIdRef.current = exercise.id
    if (toggledOn && !reducedMotion) {
      starScale.value = withSequence(
        withSpring(1.25, { damping: 12, stiffness: 450, mass: 0.6 }),
        withSpring(1, { damping: 14, stiffness: 320, mass: 0.7 })
      )
    }
  }, [exercise.id, favorite, starScale, reducedMotion])

  const starAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: starScale.value }],
  }))
  const accessibilityLabel = useMemo(
    () =>
      [
        `View ${exercise.name}`,
        ...new Set([...exercise.primaryMuscles, ...exercise.secondaryMuscles]),
        ...(exercise.equipment ? [exerciseLabel(exercise.equipment)] : []),
      ].join(', '),
    [exercise]
  )
  const subtitle = useMemo(() => {
    const primary =
      exercise.primaryMuscles.map(exerciseLabel).join(', ') || exerciseLabel(exercise.category)
    return exercise.equipment ? `${primary} · ${exerciseLabel(exercise.equipment)}` : primary
  }, [exercise])

  const open = () => onSelect(exercise, rowRef.current)
  const toggleFavorite = () => onFavorite(exercise.id)
  const favoriteAction = { label: favorite ? 'Unfavorite' : 'Favorite', onPress: toggleFavorite }
  const row = (
    <View>
      <View className="flex-row items-center py-[4px]">
        <Pressable
          ref={rowRef}
          accessibilityRole="button"
          className="min-h-[52px] min-w-0 flex-1 flex-row items-center gap-field rounded-control px-2 py-[6px] focus:border active:bg-raised focus:border-accent"
          accessibilityLabel={accessibilityLabel}
          onPress={open}
        >
          <ExerciseBadge cardio={exercise.category === 'CARDIO'} equipment={exercise.equipment} />
          <View className="min-w-0 flex-1">
            <UiText textRole="rowTitle">{exercise.name}</UiText>
            <UiText textRole="rowSummary">{subtitle}</UiText>
          </View>
        </Pressable>
        <IconButton
          variant="ghost"
          accessibilityRole="checkbox"
          accessibilityLabel={`Favorite ${exercise.name}`}
          accessibilityState={{ checked: favorite }}
          onPress={toggleFavorite}
        >
          <Animated.View style={starAnimatedStyle}>
            <Star
              size={17}
              color={favorite ? colors.accent : colors.muted}
              fill={favorite ? colors.accent : 'none'}
              aria-hidden
            />
          </Animated.View>
        </IconButton>
      </View>
      {!isLast && <View className="mx-2 border-b border-divider" />}
    </View>
  )
  return (
    <CardActions
      id={exercise.id}
      title={exercise.name}
      subtitle={subtitle}
      detail={
        exercise.secondaryMuscles.length
          ? 'Also works ' + exercise.secondaryMuscles.map(exerciseLabel).join(', ')
          : undefined
      }
      actions={[{ label: 'View exercise', onPress: open }, favoriteAction]}
      swipeActions={[favoriteAction]}
    >
      {row}
    </CardActions>
  )
})

const keyExtractor = (exercise: ApiExercise) => exercise.id

export function ExerciseCollectionScreen({
  nativeSearch = false,
  onAddToSession,
  onSessionAdded,
}: {
  nativeSearch?: boolean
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
  const searchBar = useRef<SearchBarCommands>(null)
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
    searchBar.current?.clearText()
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
        isLast={index === results.length - 1}
        favorite={favoriteSet.has(item.id)}
        onFavorite={handleToggleFavorite}
        onSelect={handleSelect}
      />
    ),
    [results.length, favoriteSet, handleToggleFavorite, handleSelect]
  )

  const filters = (
    <View className="gap-[2px] px-page pt-compact">
      {!nativeSearch && (
        <View className="justify-center">
          <TextField
            value={search}
            onChangeText={setSearch}
            accessibilityLabel="Search exercise collection"
            placeholder="Name, muscle or equipment"
            returnKeyType="search"
            autoCorrect={false}
            onSubmitEditing={() => Keyboard.dismiss()}
            className="h-touch rounded-full border-transparent bg-surface pl-10 pr-11"
          />
          <View pointerEvents="none" className="absolute left-field">
            <Search size={17} color={colors.muted} aria-hidden />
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
      )}
      <View className="flex-row flex-wrap items-center justify-between">
        <ExerciseShortcuts value={scope} onChange={setScope} />
        <View className="flex-row">
          <IconButton
            ref={muscleRef}
            variant={muscles.muscles.length ? 'secondary' : 'ghost'}
            accessibilityLabel={`Primary muscle: ${muscles.label}`}
            onPress={() => {
              Keyboard.dismiss()
              setMuscleOpen(true)
            }}
          >
            <BicepsFlexed
              size={18}
              color={muscles.muscles.length ? colors.onSecondaryContainer : colors.foreground}
              aria-hidden
            />
          </IconButton>
          <IconButton
            ref={filterRef}
            variant={equipment ? 'secondary' : 'ghost'}
            onPress={() => {
              Keyboard.dismiss()
              setFilterOpen(true)
            }}
            accessibilityLabel={`Filter equipment: ${equipment ? exerciseLabel(equipment) : 'All equipment'}`}
          >
            <SlidersHorizontal
              size={18}
              color={equipment ? colors.onSecondaryContainer : colors.foreground}
              aria-hidden
            />
          </IconButton>
        </View>
      </View>
      {filtering && (
        <View className="flex-row items-center justify-between gap-compact">
          <UiText className="flex-1" textRole="rowSummary" accessibilityLiveRegion="polite">
            {[
              `${results.length} of ${collection.length}`,
              muscles.muscles.length > 0 && muscles.label,
              equipment && exerciseLabel(equipment),
            ]
              .filter(Boolean)
              .join(' · ')}
          </UiText>
          <Button
            variant="ghost"
            density="compact"
            accessibilityLabel="Clear all filters"
            onPress={reset}
          >
            <UiText textRole="captionEmphasis">Clear</UiText>
          </Button>
        </View>
      )}
    </View>
  )

  return (
    <View className="flex-1 bg-background">
      <View className="w-full max-w-3xl flex-1 self-center">
        {nativeSearch ? (
          <Stack.SearchBar
            ref={searchBar}
            placeholder="Name, muscle or equipment"
            placement="integratedButton"
            allowToolbarIntegration={false}
            hideWhenScrolling={false}
            obscureBackground={false}
            autoCapitalize="none"
            onChangeText={(event) => setSearch(event.nativeEvent.text)}
            onCancelButtonPress={() => setSearch('')}
          />
        ) : (
          filters
        )}
        <FlashList
          ref={listRef}
          contentInsetAdjustmentBehavior={nativeSearch ? 'automatic' : undefined}
          ListHeaderComponent={nativeSearch ? filters : undefined}
          style={{ flex: 1 }}
          data={results}
          keyExtractor={keyExtractor}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: 8, paddingBottom: bottomInset }}
          renderItem={renderItem}
          ListEmptyComponent={
            <View className="gap-field py-section">
              <UiText textRole="cardTitle">No matching movements.</UiText>
              <UiText textRole="bodyMuted">
                {scope === 'Favorites'
                  ? 'Tap a star to save an exercise, or clear filters.'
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
        <CadenceOverlay
          open={muscleOpen}
          onOpenChange={setMuscleOpen}
          title="Primary muscle"
          snapPoints={[70]}
          returnFocusRef={muscleRef}
        >
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 2 }}>
            {muscleGroups.map((group) => (
              <Button
                key={group.label}
                variant="ghost"
                shape="control"
                density="regular"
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
      </View>

      <CadenceOverlay
        open={filterOpen}
        onOpenChange={setFilterOpen}
        title="Equipment"
        snapPoints={[70]}
        returnFocusRef={filterRef}
      >
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 2 }}>
          {[
            { value: null, label: 'All equipment' },
            ...equipmentOptions.map((value) => ({ value, label: exerciseLabel(value) })),
          ].map((option) => (
            <Button
              key={option.value ?? 'all'}
              variant="ghost"
              shape="control"
              density="regular"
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
              <UiText textRole="sectionHeading" className="flex-1" accessibilityRole="header">
                {selected.name}
              </UiText>
              <IconButton
                variant="ghost"
                accessibilityLabel="Close exercise details"
                onPress={() => setDetailOpen(false)}
              >
                <X size={20} />
              </IconButton>
            </View>
            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ gap: 12, paddingBottom: 16 }}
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
                <Button
                  variant="ghost"
                  className="flex-row gap-compact"
                  onPress={() => handleToggleFavorite(selected.id)}
                >
                  <Star
                    size={16}
                    color={colors.accent}
                    fill={favoriteSet.has(selected.id) ? colors.accent : 'none'}
                    aria-hidden
                  />
                  <UiText textRole="captionEmphasis">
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
                  <View key={label} className="rounded-[9px] bg-surface px-2 py-compact">
                    <UiText textRole="caption">{label}</UiText>
                  </View>
                ))}
              </View>
              <View
                style={{ height: DEMO_HEIGHT }}
                className="items-stretch justify-center overflow-hidden rounded-card bg-raised"
                pointerEvents="none"
              >
                <ExerciseDemo
                  height={DEMO_HEIGHT}
                  exerciseId={selected.id}
                  exerciseName={selected.name}
                />
              </View>
              <View className="flex-row items-center gap-field border-y border-divider py-compact">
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
              <View className="gap-field">
                <UiText textRole="captionEmphasis" accessibilityRole="header">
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
