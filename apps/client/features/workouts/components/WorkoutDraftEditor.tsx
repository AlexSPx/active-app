import { useEffect, useMemo, useState } from 'react'
import { Alert, Pressable, View } from 'react-native'
import { usePreventRemove, useHeaderHeight } from 'expo-router/react-navigation'
import { Stack, useRouter, type Href } from 'expo-router'
import { Button, TextField, UiText } from '../../../components/ui/Controls'
import { CadenceOverlay } from '../../../components/ui/CadenceOverlay'
import { ExerciseEditor, SupersetDraftCard } from '../../exercises'
import { validateWorkoutData } from '../../../utils/workoutUtils'
import type { WorkoutDraftSetType, WorkoutExercise, WorkoutSet } from '../../../types/workout'
import { BackHeaderButton } from '../../../navigation/BackHeaderButton'
import type { WorkoutBannerId } from '../../../types/workoutBanner'
import {
  adjustSupersetRounds,
  groupSupersetItems,
  isTimedWorkoutExercise,
  moveWorkoutBlock,
  pairExercisesAsSuperset,
  swapSupersetExercises,
  ungroupSuperset,
} from '../supersets'
import {
  GuidedCreationFrame,
  GuidedDetailsBack,
  GuidedNotes,
} from '../../../components/ui/GuidedCreation'
import { useGuidedCreation } from '../../../navigation/useGuidedCreation'
import { GuidedWorkoutBanner } from './GuidedWorkoutBanner'
import { Plus, Repeat } from '../../../components/ui/icons'
import { useCadenceColors } from '../../../components/ui/useCadenceColors'

interface Props {
  editing?: boolean
  backLabel?: string
  backFallback?: Href
  initialName?: string
  initialNotes?: string
  initialBanner?: WorkoutBannerId
  initialSignature?: string
  exercises: WorkoutExercise[]
  setExercises: (exercises: WorkoutExercise[]) => void
  updateExerciseSets: (id: string, sets: WorkoutSet[]) => void
  addSetToExercise: (id: string, setType?: WorkoutDraftSetType) => void
  removeSetFromExercise: (id: string, index: number) => void
  clearExercises: () => void
  saving: boolean
  error: string | null
  onSave: (name: string, notes: string, banner: WorkoutBannerId) => Promise<void>
}

export function WorkoutDraftEditor({
  editing,
  backLabel = 'Workouts',
  backFallback = '/(tabs)/(workouts)',
  initialName = '',
  initialNotes = '',
  initialBanner = 'plates',
  initialSignature = '[]',
  exercises,
  setExercises,
  updateExerciseSets,
  addSetToExercise,
  removeSetFromExercise,
  clearExercises,
  saving,
  error,
  onSave,
}: Props) {
  const router = useRouter()
  const colors = useCadenceColors()
  const guided = useGuidedCreation(true, saving)
  const headerHeight = useHeaderHeight()
  const [name, setName] = useState(initialName)
  const [notes, setNotes] = useState(initialNotes)
  const [banner, setBanner] = useState(initialBanner)
  const [discarded, setDiscarded] = useState(false)
  const [supersetPickerOpen, setSupersetPickerOpen] = useState(false)
  const [supersetSelection, setSupersetSelection] = useState<number[]>([])

  const blocks = useMemo(() => groupSupersetItems(exercises), [exercises])
  const pairableSingles = useMemo(
    () =>
      blocks.filter(
        (block): block is Extract<(typeof blocks)[number], { kind: 'single' }> =>
          block.kind === 'single' && !isTimedWorkoutExercise(block.item)
      ),
    [blocks]
  )

  const openSupersetPicker = () => {
    setSupersetSelection(
      pairableSingles.length === 2 ? [pairableSingles[0].index, pairableSingles[1].index] : []
    )
    setSupersetPickerOpen(true)
  }

  const toggleSupersetCandidate = (exerciseIndex: number) => {
    setSupersetSelection((current) => {
      if (current.includes(exerciseIndex)) {
        return current.filter((idx) => idx !== exerciseIndex)
      }
      if (current.length >= 2) {
        return [current[1], exerciseIndex]
      }
      return [...current, exerciseIndex]
    })
  }

  const confirmSupersetSelection = () => {
    if (supersetSelection.length !== 2) return
    setExercises(pairExercisesAsSuperset(exercises, supersetSelection[0], supersetSelection[1]))
    setSupersetPickerOpen(false)
    setSupersetSelection([])
  }

  useEffect(() => {
    setName(initialName)
    setNotes(initialNotes)
    setBanner(initialBanner)
  }, [initialName, initialNotes, initialBanner])

  const exercisesSignature = useMemo(() => JSON.stringify(exercises), [exercises])
  const dirty =
    name !== initialName ||
    notes !== initialNotes ||
    banner !== initialBanner ||
    exercisesSignature !== initialSignature
  usePreventRemove(dirty && !saving && !discarded, ({ repeat }) => {
    Alert.alert('Discard workout?', 'Your changes will be lost.', [
      { text: 'Keep editing', style: 'cancel' },
      {
        text: 'Discard workout',
        style: 'destructive',
        onPress: () => {
          clearExercises()
          setDiscarded(true)
          repeat()
        },
      },
    ])
  })

  const validation = validateWorkoutData(name, exercises, notes)
  const details = guided.step === 1
  const nameIssue = name.trim() ? null : 'Enter a workout name.'
  const targetCount = exercises.reduce((total, exercise) => total + exercise.sets.length, 0)
  const addExercises = () =>
    router.push({
      pathname: '/exercises/search',
      params: { ctx: editing ? 'edit' : 'create', workoutName: name.trim() },
    })

  return (
    <View className="flex-1 bg-background">
      <Stack.Screen
        options={{
          title: '',
          headerBackTitle: backLabel,
          headerBackVisible: false,
          headerLeft: () =>
            guided.step === 2 ? (
              <GuidedDetailsBack onPress={() => guided.change(1)} disabled={saving} />
            ) : (
              <BackHeaderButton label={backLabel} fallback={backFallback} />
            ),
          headerRight: () => (
            <Button
              variant="ghost"
              density="compact"
              onPress={() => router.back()}
              disabled={saving}
            >
              <UiText textRole="captionEmphasis">Cancel</UiText>
            </Button>
          ),
        }}
      />
      <GuidedCreationFrame
        step={guided.step}
        stepLabel={details ? 'Details' : 'Exercises'}
        title={
          details
            ? editing
              ? 'Edit workout'
              : 'Create workout'
            : editing
              ? 'Edit exercises'
              : 'Add exercises'
        }
        action={details ? 'Next: Exercises' : editing ? 'Save changes' : 'Save workout'}
        onAction={() => {
          if (details) {
            if (nameIssue) guided.setAttempted(true)
            else guided.change(2)
          } else if (validation) guided.setAttempted(true)
          else void onSave(name.trim(), notes, banner)
        }}
        issue={guided.attempted ? (details ? nameIssue : validation) : null}
        saving={saving}
        keyboardOffset={headerHeight}
      >
        {!!error && (
          <UiText textRole="bodyDestructive" accessibilityRole="alert">
            {error}
          </UiText>
        )}
        {details ? (
          <>
            <View className="gap-compact">
              <UiText textRole="bodyEmphasis">Workout name</UiText>
              <TextField
                accessibilityLabel="Workout name, required"
                placeholder="e.g. Upper body A"
                value={name}
                onChangeText={setName}
                maxLength={100}
                returnKeyType="next"
                onSubmitEditing={() => (nameIssue ? guided.setAttempted(true) : guided.change(2))}
              />
            </View>
            <GuidedWorkoutBanner value={banner} onChange={setBanner} disabled={saving} />
            <GuidedNotes value={notes} onChange={setNotes} limit={1000} label="Notes, optional" />
          </>
        ) : (
          <View className="gap-field">
            <View className="min-w-0 flex-row flex-wrap items-center justify-between gap-compact">
              <View className="flex-row flex-wrap items-baseline gap-compact">
                <UiText textRole="bodyEmphasis" accessibilityRole="header">
                  Exercises
                </UiText>
                {!!exercises.length && <UiText textRole="caption">{targetCount} targets</UiText>}
              </View>
              {pairableSingles.length >= 2 && (
                <Button
                  variant="ghost"
                  density="compact"
                  className="flex-row gap-compact"
                  accessibilityLabel="Group exercises into a superset"
                  onPress={openSupersetPicker}
                >
                  <Repeat size={15} color={colors.accent} aria-hidden />
                  <UiText textRole="captionEmphasis">Group superset</UiText>
                </Button>
              )}
            </View>
            <Button
              variant="secondary"
              shape="control"
              className="min-h-action w-full flex-row gap-compact"
              accessibilityLabel="Add exercises"
              onPress={addExercises}
            >
              <Plus size={16} color={colors.onSecondaryContainer} aria-hidden />
              <UiText textRole="captionOnSecondary">Add exercises</UiText>
            </Button>
            {!!blocks.length && (
              <View className="-mx-2">
                {blocks.map((block, blockIndex) => {
                  if (block.kind === 'superset') {
                    return (
                      <SupersetDraftCard
                        key={block.groupId}
                        letter={block.letter}
                        label={block.label}
                        exercises={block.items}
                        canMoveUp={blockIndex > 0}
                        canMoveDown={blockIndex < blocks.length - 1}
                        onUpdateSets={updateExerciseSets}
                        onAdjustRounds={(delta) =>
                          setExercises(adjustSupersetRounds(exercises, block.groupId, delta))
                        }
                        onSwap={() => setExercises(swapSupersetExercises(exercises, block.groupId))}
                        onMove={(direction) =>
                          setExercises(moveWorkoutBlock(exercises, block.indices[0], direction))
                        }
                        onUngroup={() => setExercises(ungroupSuperset(exercises, block.groupId))}
                      />
                    )
                  }

                  const { item: exercise, index } = block
                  const nextBlock = blocks[blockIndex + 1]
                  const prevBlock = blocks[blockIndex - 1]
                  const canPairNext =
                    !isTimedWorkoutExercise(exercise) &&
                    nextBlock?.kind === 'single' &&
                    !isTimedWorkoutExercise(nextBlock.item)
                  const canPairPrev =
                    !canPairNext &&
                    !isTimedWorkoutExercise(exercise) &&
                    prevBlock?.kind === 'single' &&
                    !isTimedWorkoutExercise(prevBlock.item)
                  const partnerBlock = canPairNext ? nextBlock : canPairPrev ? prevBlock : null

                  return (
                    <ExerciseEditor
                      key={exercise.id}
                      exercise={exercise}
                      onUpdateSets={updateExerciseSets}
                      onAddSet={addSetToExercise}
                      onRemoveSet={removeSetFromExercise}
                      onMove={(direction) =>
                        setExercises(moveWorkoutBlock(exercises, index, direction))
                      }
                      canMoveUp={blockIndex > 0}
                      canMoveDown={blockIndex < blocks.length - 1}
                      onRemove={() =>
                        setExercises(exercises.filter((item) => item.id !== exercise.id))
                      }
                      pairPartnerName={
                        partnerBlock?.kind === 'single' ? partnerBlock.item.name : undefined
                      }
                      onPairAsSuperset={
                        partnerBlock?.kind === 'single'
                          ? () =>
                              setExercises(
                                pairExercisesAsSuperset(
                                  exercises,
                                  canPairNext ? index : partnerBlock.index,
                                  canPairNext ? partnerBlock.index : index
                                )
                              )
                          : undefined
                      }
                    />
                  )
                })}
              </View>
            )}
          </View>
        )}
      </GuidedCreationFrame>
      {supersetPickerOpen && (
        <CadenceOverlay
          open
          onOpenChange={(open) => {
            setSupersetPickerOpen(open)
            if (!open) setSupersetSelection([])
          }}
          title="Group superset"
        >
          <View className="gap-field">
            <UiText textRole="bodyMuted">
              Choose two strength exercises to alternate with rest after each round.
            </UiText>
            <View className="gap-compact">
              {pairableSingles.map(({ item, index }) => {
                const slot = supersetSelection.indexOf(index)
                const selected = slot >= 0
                return (
                  <Pressable
                    key={`${item.id}-${index}`}
                    className={`min-h-touch flex-row items-center gap-field rounded-control border px-field py-2 ${selected ? 'border-accent bg-secondary-container' : 'border-divider bg-surface'}`}
                    accessibilityRole="checkbox"
                    accessibilityLabel={item.name}
                    accessibilityState={{ checked: selected }}
                    onPress={() => toggleSupersetCandidate(index)}
                  >
                    <View
                      className={`size-[28px] items-center justify-center rounded-full ${selected ? 'bg-accent' : 'bg-raised'}`}
                    >
                      <UiText textRole={selected ? 'captionOnAccent' : 'caption'} tabular>
                        {selected ? `${slot + 1}` : '+'}
                      </UiText>
                    </View>
                    <UiText
                      textRole={selected ? 'captionOnSecondary' : 'bodyEmphasis'}
                      className="flex-1"
                    >
                      {item.name}
                    </UiText>
                  </Pressable>
                )
              })}
            </View>
            <Button
              disabled={supersetSelection.length !== 2}
              accessibilityLabel="Create superset"
              onPress={confirmSupersetSelection}
            >
              Group as superset
            </Button>
            <Button
              variant="secondary"
              onPress={() => {
                setSupersetPickerOpen(false)
                setSupersetSelection([])
              }}
            >
              Cancel
            </Button>
          </View>
        </CadenceOverlay>
      )}
    </View>
  )
}
