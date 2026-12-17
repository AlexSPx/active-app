import { useEffect, useMemo, useState } from 'react'
import { Alert, KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native'
import { usePreventRemove, useHeaderHeight } from 'expo-router/react-navigation'
import { Stack, useRouter, type Href } from 'expo-router'
import { Button, TextField, UiText } from '../../../components/ui/Controls'
import { ExerciseEditor } from '../../exercises'
import { validateWorkoutData } from '../../../utils/workoutUtils'
import type { WorkoutDraftSetType, WorkoutExercise, WorkoutSet } from '../../../types/workout'
import { BackHeaderButton } from '../../../navigation/BackHeaderButton'
import type { WorkoutBannerId } from '../../../types/workoutBanner'
import { WorkoutBannerPicker } from './WorkoutBannerPicker'
import { moveWorkoutExercise } from '../workoutDraftUtils'
import {
  GuidedCreationFrame,
  GuidedDetailsBack,
  GuidedNotes,
  useGuidedCreation,
} from '../../../components/ui/GuidedCreation'
import { GuidedWorkoutBanner } from './GuidedWorkoutBanner'
import { Plus } from '../../../components/ui/icons'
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
  const guided = useGuidedCreation(!editing, saving)
  const headerHeight = useHeaderHeight()
  const [name, setName] = useState(initialName)
  const [notes, setNotes] = useState(initialNotes)
  const [banner, setBanner] = useState(initialBanner)
  const [discarded, setDiscarded] = useState(false)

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
  const canSave = !validation && !saving
  const addExercises = () =>
    router.push({
      pathname: '/exercises/search',
      params: { ctx: editing ? 'edit' : 'create', workoutName: name.trim() },
    })

  const header = (
    <Stack.Screen
      options={{
        title: '',
        headerBackTitle: backLabel,
        headerBackVisible: false,
        headerLeft: () =>
          !editing && guided.step === 2 ? (
            <GuidedDetailsBack onPress={() => guided.change(1)} disabled={saving} />
          ) : (
            <BackHeaderButton label={backLabel} fallback={backFallback} />
          ),
        headerRight: () => (
          <Button variant="ghost" density="compact" onPress={() => router.back()} disabled={saving}>
            <UiText textRole="captionEmphasis">Cancel</UiText>
          </Button>
        ),
      }}
    />
  )

  if (!editing) {
    const details = guided.step === 1
    const nameIssue = name.trim() ? null : 'Enter a workout name.'
    const addAction = (
      <Button
        variant={exercises.length ? 'ghost' : 'secondary'}
        shape="control"
        className="flex-row gap-compact"
        accessibilityLabel="Add exercises"
        onPress={addExercises}
      >
        <Plus
          size={16}
          color={exercises.length ? colors.accent : colors.onSecondaryContainer}
          aria-hidden
        />
        <UiText textRole={exercises.length ? 'captionEmphasis' : 'captionOnSecondary'}>
          Add exercises
        </UiText>
      </Button>
    )
    return (
      <View className="flex-1 bg-background">
        {header}
        <GuidedCreationFrame
          step={guided.step}
          stepLabel={details ? 'Details' : 'Exercises'}
          title={details ? 'Create workout' : 'Add exercises'}
          action={details ? 'Next: Exercises' : 'Save workout'}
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
              <GuidedWorkoutBanner value={banner} onChange={setBanner} />
              <GuidedNotes value={notes} onChange={setNotes} limit={1000} label="Notes, optional" />
            </>
          ) : (
            <View className="gap-compact">
              <View className="flex-row items-center justify-between gap-field">
                <View className="min-w-0 flex-1 flex-row flex-wrap items-baseline gap-compact">
                  <UiText textRole="bodyEmphasis" accessibilityRole="header">
                    Exercises
                  </UiText>
                  {!!exercises.length && (
                    <UiText textRole="caption">
                      {exercises.reduce((total, exercise) => total + exercise.sets.length, 0)}{' '}
                      targets
                    </UiText>
                  )}
                </View>
                {!!exercises.length && addAction}
              </View>
              <View className="overflow-hidden rounded-[20px] bg-surface">
                {exercises.length ? (
                  exercises.map((exercise, index) => (
                    <View
                      key={exercise.id}
                      className={index > 0 ? 'border-t border-divider' : undefined}
                    >
                      <ExerciseEditor
                        compact
                        exercise={exercise}
                        onUpdateSets={updateExerciseSets}
                        onAddSet={addSetToExercise}
                        onRemoveSet={removeSetFromExercise}
                        onMove={(direction) =>
                          setExercises(moveWorkoutExercise(exercises, index, direction))
                        }
                        canMoveUp={index > 0}
                        canMoveDown={index < exercises.length - 1}
                        onRemove={() =>
                          setExercises(exercises.filter((item) => item.id !== exercise.id))
                        }
                      />
                    </View>
                  ))
                ) : (
                  <View className="items-center p-card">{addAction}</View>
                )}
              </View>
            </View>
          )}
        </GuidedCreationFrame>
      </View>
    )
  }

  return (
    <View className="flex-1 bg-background">
      {header}
      <KeyboardAvoidingView
        className="flex-1"
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={headerHeight}
      >
        <ScrollView
          className="flex-1"
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View className="w-full max-w-3xl self-center gap-section p-page">
            <View className="gap-compact">
              <UiText textRole="screenTitle" accessibilityRole="header">
                {editing ? 'Edit workout.' : 'Create workout.'}
              </UiText>
              <UiText textRole="bodyMuted">Choose your exercises, then set your targets.</UiText>
            </View>

            <View className="gap-field">
              <View className="gap-compact">
                <UiText textRole="bodyEmphasis">Workout name</UiText>
                <TextField
                  accessibilityLabel="Workout name, required"
                  placeholder="e.g. Lower body foundations"
                  value={name}
                  onChangeText={setName}
                  maxLength={100}
                  returnKeyType="next"
                />
              </View>
              <WorkoutBannerPicker value={banner} onChange={setBanner} disabled={saving} />
              <View className="gap-compact">
                <View className="flex-row items-center justify-between">
                  <UiText textRole="bodyEmphasis">Notes</UiText>
                  <UiText textRole="caption">Optional</UiText>
                </View>
                <TextField
                  className="h-32 min-h-32 py-field"
                  accessibilityLabel="Notes, optional"
                  placeholder="Anything to remember for this session"
                  value={notes}
                  onChangeText={setNotes}
                  maxLength={1000}
                  multiline
                  textAlignVertical="top"
                />
              </View>
            </View>

            <View className="gap-field">
              <View className="gap-compact">
                <View className="flex-row items-center justify-between gap-field">
                  <UiText textRole="cardTitle" accessibilityRole="header">
                    Exercises
                  </UiText>
                  <Button
                    variant="ghost"
                    density="compact"
                    accessibilityLabel="Add exercises"
                    onPress={addExercises}
                  >
                    <UiText textRole="captionEmphasis">+ Add</UiText>
                  </Button>
                </View>
                <UiText textRole="caption">
                  {exercises.length} exercises ·{' '}
                  {exercises.reduce((total, exercise) => total + exercise.sets.length, 0)} sets
                </UiText>
              </View>
              {exercises.length === 0 ? (
                <View className="gap-field border-t border-divider pt-section">
                  <UiText textRole="cardTitle">Start with an exercise.</UiText>
                  <UiText textRole="bodyMuted">
                    Add the lifts or cardio you want in this workout.
                  </UiText>
                </View>
              ) : (
                exercises.map((exercise, index) => (
                  <ExerciseEditor
                    key={exercise.id}
                    exercise={exercise}
                    onUpdateSets={updateExerciseSets}
                    onAddSet={addSetToExercise}
                    onRemoveSet={removeSetFromExercise}
                    onMove={(direction) =>
                      setExercises(moveWorkoutExercise(exercises, index, direction))
                    }
                    canMoveUp={index > 0}
                    canMoveDown={index < exercises.length - 1}
                    onRemove={() =>
                      setExercises(exercises.filter((item) => item.id !== exercise.id))
                    }
                  />
                ))
              )}
              <Button
                variant="ghost"
                className="h-action flex-row gap-compact border border-dashed border-divider"
                onPress={addExercises}
              >
                <UiText textRole="captionEmphasis">+ Add exercises</UiText>
              </Button>
              {error && (
                <UiText textRole="bodyDestructive" accessibilityRole="alert">
                  {error}
                </UiText>
              )}
            </View>
          </View>
        </ScrollView>

        <View className="border-t border-divider bg-background px-page py-field">
          <View className="w-full max-w-3xl self-center gap-compact">
            <UiText
              textRole={validation ? 'captionDestructive' : 'caption'}
              accessibilityLiveRegion="polite"
            >
              {validation ?? 'Ready to save your workout.'}
            </UiText>
            <Button
              disabled={!canSave}
              loading={saving}
              accessibilityHint={validation ?? undefined}
              onPress={() => void onSave(name.trim(), notes, banner)}
            >
              {saving ? 'Saving…' : editing ? 'Save changes' : 'Save workout'}
            </Button>
          </View>
        </View>
      </KeyboardAvoidingView>
    </View>
  )
}
