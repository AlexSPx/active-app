import { useState } from 'react'
import { View } from 'react-native'
import { Button, UiText } from '../../../components/ui/Controls'
import { exerciseCatalogById } from '../../../lib/data/exercises'
import { getProfileScope, isCurrentProfile } from '../../../lib/profileScope'
import { useSettingsStore } from '../../settings/stores/settingsStore'
import { useRunningWorkoutStore } from '../../workout-session/stores/runningWorkoutStore'
import { nextSetAdvice, shortenWorkout, swapChoices, type LiveSuggestion } from '../../../../../coach/src/liveWorkout'

type Page = 'menu' | 'choose' | 'technique' | 'swap' | LiveSuggestion

export default function LiveWorkoutCoach({ onClose }: { onClose: () => void }) {
  const exercises = useRunningWorkoutStore((state) => state.runningWorkout?.exercises)
  const [snapshot] = useState(() => ({ exercises, owner: getProfileScope() }))
  const unit = useSettingsStore((state) => state.bodyWeightUnit)
  const started =
    snapshot.exercises?.filter(
      (item) =>
        item.sessionSets.some((set) => set.completed) &&
        item.sessionSets.some((set) => !set.completed)
    ) ?? []
  const [index, setIndex] = useState(() => {
    if (exercises && started.length === 1) return exercises.indexOf(started[0])
    return Math.max(
      0,
      exercises?.findIndex((item) => item.sessionSets.some((set) => !set.completed)) ?? 0
    )
  })
  const [page, setPage] = useState<Page>('menu')
  const [failed, setFailed] = useState(false)
  const coachMemory = useSettingsStore((state) => state.coachMemory)
  const trainingPreferences = useSettingsStore((state) => state.trainingPreferences)
  const exercise = exercises?.[index]
  const option = (label: string, onPress: () => void) => (
    <Button key={label} variant="secondary" accessibilityLabel={label} onPress={onPress}>
      <UiText textRole="captionOnSecondary">{label}</UiText>
    </Button>
  )
  const stale = failed || !isCurrentProfile(snapshot.owner) || snapshot.exercises !== exercises
  function content() {
    if (stale || !exercises || !exercise) {
      return (
        <UiText textRole="body">Your session changed. Reopen Coach for updated suggestions.</UiText>
      )
    }
    const sets = exercise.sessionSets
    const remaining = sets.filter((set) => !set.completed).length
    if (page === 'choose')
      return exercises.map((item, i) =>
        option(i + 1 + '. ' + item.name, () => {
          setIndex(i)
          setPage('menu')
        })
      )
    const steps = exerciseCatalogById.get(exercise.id)?.instructions ?? exercise.instructions
    if (page === 'technique') {
      if (!steps?.length)
        return (
          <UiText textRole="body">No technique instructions available for this exercise.</UiText>
        )
      return steps.map((step, i) => (
        <UiText key={i} textRole="body">
          {i + 1}. {step}
        </UiText>
      ))
    }
    if (page === 'swap') {
      const choices = swapChoices(exercises, exercise, { coachMemory, trainingPreferences })
      return choices.length ? (
        <>
          <UiText textRole="body">Choose a similar exercise with equipment you can use now.</UiText>
          {choices.map((item) => option(item.replacement.name, () => setPage(item)))}
        </>
      ) : (
        <UiText textRole="body">
          No matching alternative found. Swaps require an unstarted, standalone strength exercise
          that appears once in the workout.
        </UiText>
      )
    }
    if (page !== 'menu') {
      const { updated } = page
      return (
        <>
          <UiText textRole="cardTitle">{page.title}</UiText>
          <UiText textRole="body">{page.detail}</UiText>
          {updated && (
            <Button
              accessibilityLabel="Apply to this workout only"
              onPress={() => {
                if (
                  useRunningWorkoutStore
                    .getState()
                    .applyCoachSuggestion(snapshot.owner, exercises, updated)
                )
                  onClose()
                else setFailed(true)
              }}
            >
              <UiText textRole="buttonOnAccent">Apply to this workout only</UiText>
            </Button>
          )}
        </>
      )
    }
    const strength =
      exercise.category !== 'CARDIO' && exercise.coachPrescription?.sets[0]?.kind !== 'timed'
    return (
      <>
        <UiText textRole="rowSummary">
          {sets.length - remaining} of {sets.length} checked · Changes apply only to this session.
        </UiText>
        {exercises.length > 1 && option('Choose another exercise', () => setPage('choose'))}
        {strength && remaining > 0 && remaining < sets.length && (
          <>
            {option('Last set felt easy', () =>
              setPage(nextSetAdvice(exercises, exercise, 'easy', unit))
            )}
            {option('I missed my target', () =>
              setPage(nextSetAdvice(exercises, exercise, 'missed', unit))
            )}
          </>
        )}
        {!!steps?.length && option('Show technique', () => setPage('technique'))}
        {strength &&
          remaining === sets.length &&
          !exercise.supersetGroup &&
          option('Swap exercise', () => setPage('swap'))}
        {exercises.some((item) => item.sessionSets.some((set) => !set.completed)) &&
          option('Shorten workout', () => setPage(shortenWorkout(exercises)))}
      </>
    )
  }
  return (
    <View className="gap-field">
      {!stale && exercise && page !== 'choose' && (
        <UiText textRole="cardTitle">{exercise.name}</UiText>
      )}
      {content()}

      <View className="flex-row gap-field">
        {!stale && page !== 'menu' && (
          <Button
            className="flex-1"
            variant="ghost"
            accessibilityLabel="Back to suggestions"
            onPress={() => setPage('menu')}
          >
            <UiText textRole="captionEmphasis">Back</UiText>
          </Button>
        )}
        <Button
          className="flex-1"
          variant="ghost"
          accessibilityLabel="Close Coach"
          onPress={onClose}
        >
          <UiText textRole="captionEmphasis">Close</UiText>
        </Button>
      </View>
    </View>
  )
}
