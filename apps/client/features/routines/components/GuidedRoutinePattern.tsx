import { useCallback, useEffect, useRef, useState } from 'react'
import { Keyboard, View } from 'react-native'
import { router, useFocusEffect } from 'expo-router'
import { ActionMenu } from '../../../components/ui/ActionMenu'
import { CadenceOverlay } from '../../../components/ui/CadenceOverlay'
import { Button, UiText } from '../../../components/ui/Controls'
import { Dumbbell, Plus } from '../../../components/ui/icons'
import { useCadenceColors } from '../../../components/ui/useCadenceColors'
import { syncEngine } from '../../../lib/sync'
import type { RoutinePatternItem } from '../../../types/routine'
import { useWorkouts } from '../../workouts'
import { applyWorkoutSelection, reindexPattern } from '../routineDraft'
import { startWorkoutPickerReturn, takeWorkoutPickerReturn } from '../workoutPickerReturn'
import { RoutineEditorSheet } from './RoutineEditorSheet'

type Target = { type: 'week' } | { type: 'day'; index: number | null }
type Picker = { target: Target; selection: string[]; query?: string }

export function GuidedRoutinePattern({
  pattern: raw,
  flexible,
  onChange,
}: {
  pattern: RoutinePatternItem[]
  flexible: boolean
  onChange: (pattern: RoutinePatternItem[]) => void
}) {
  const { workouts, loading, error, refetch } = useWorkouts()
  const colors = useCadenceColors()
  const pattern = raw.map((day) => ({
    ...day,
    workoutId: day.workoutId ? syncEngine.resolveId('workouts', day.workoutId) : null,
  }))
  const [picker, setPicker] = useState<Picker | null>(null)
  const [addingDay, setAddingDay] = useState(false)
  const afterAddDay = useRef<(() => void) | null>(null)
  const returnToPicker = useRef<{ ticket: string; picker: Picker } | null>(null)

  useEffect(
    () => () => {
      const current = returnToPicker.current
      if (current) takeWorkoutPickerReturn(current.ticket)
    },
    []
  )

  useFocusEffect(
    useCallback(() => {
      const current = returnToPicker.current
      if (!current) return
      returnToPicker.current = null
      const id = takeWorkoutPickerReturn(current.ticket)
      if (!id) {
        setPicker(current.picker)
        return
      }
      const selection =
        current.picker.target.type === 'day'
          ? [id]
          : Array.from(new Set([...current.picker.selection, id]))
      setPicker({ target: current.picker.target, selection, query: '' })
    }, [])
  )

  const update = (next: RoutinePatternItem[]) => onChange(reindexPattern(next))
  const choose = (target: Target) => {
    Keyboard.dismiss()
    const selection =
      target.type === 'week'
        ? pattern.flatMap((item) => (item.workoutId ? [item.workoutId] : []))
        : target.index == null
          ? []
          : [pattern[target.index]?.workoutId].filter((id): id is string => !!id)
    setPicker({ target, selection })
  }
  const setDay = (index: number | null, kind: RoutinePatternItem['dayType'], id?: string) => {
    const day = { dayIndex: 0, dayType: kind, workoutId: id ?? null }
    update(index == null ? [...pattern, day] : pattern.map((item, i) => (i === index ? day : item)))
  }
  const remove = (index: number) => update(pattern.filter((_, i) => i !== index))
  const move = (index: number, by: -1 | 1) => {
    const target = index + by
    if (target < 0 || target >= pattern.length) return
    const next = [...pattern]
    const before = next[index]
    next[index] = next[target]
    next[target] = before
    update(next)
  }
  const addLabel = flexible ? 'Choose workouts' : pattern.length ? 'Add day' : 'Add first day'
  const addAction = (
    <Button
      variant={pattern.length ? 'ghost' : 'secondary'}
      shape="control"
      className="flex-row gap-compact"
      onPress={() => (flexible ? choose({ type: 'week' }) : setAddingDay(true))}
      disabled={loading}
    >
      <Plus
        size={16}
        color={pattern.length ? colors.accent : colors.onSecondaryContainer}
        aria-hidden
      />
      <UiText textRole={pattern.length ? 'captionEmphasis' : 'captionOnSecondary'}>
        {addLabel}
      </UiText>
    </Button>
  )
  const goToWorkout = (selection: string[], query: string) => {
    if (!picker) return
    const ticket = startWorkoutPickerReturn()
    returnToPicker.current = { ticket, picker: { ...picker, selection, query } }
    setPicker(null)
    router.push({
      pathname: '/workouts/new',
      params: { returnTo: 'routine', pickerTicket: ticket },
    })
  }

  return (
    <View className="gap-compact">
      <View className="flex-row items-center justify-between gap-field">
        <View className="min-w-0 flex-1 flex-row flex-wrap items-baseline gap-compact">
          <UiText textRole="bodyEmphasis" accessibilityRole="header">
            {flexible ? 'Workouts' : 'Cycle days'}
          </UiText>
          {!!pattern.length && <UiText textRole="caption">{pattern.length}</UiText>}
        </View>
        {!!pattern.length && addAction}
      </View>
      {!!error && (
        <View className="gap-compact">
          <UiText textRole="captionDestructive" accessibilityRole="alert">
            {error}
          </UiText>
          <Button variant="ghost" onPress={() => void refetch()} className="self-start">
            Try again
          </Button>
        </View>
      )}
      <View className="overflow-hidden rounded-[20px] bg-surface">
        {pattern.length ? (
          pattern.map((day, i) => {
            const workout = workouts.find(({ id }) => id === day.workoutId)
            const rest = day.dayType === 'REST'
            const label = (flexible ? 'Workout ' : 'Day ') + (i + 1)
            const title = rest ? 'Rest' : (workout?.title ?? 'Choose workout')
            const count = workout?.workoutTemplate.exercises.length ?? 0
            const summary = flexible
              ? count + (count === 1 ? ' exercise' : ' exercises')
              : rest
                ? 'Recovery day'
                : 'Training day ' + (i + 1)
            const actions = [
              ...(!flexible
                ? [
                    { label: 'Choose workout', onPress: () => choose({ type: 'day', index: i }) },
                    { label: 'Set as rest day', onPress: () => setDay(i, 'REST'), disabled: rest },
                    { label: 'Move earlier', onPress: () => move(i, -1), disabled: i === 0 },
                    {
                      label: 'Move later',
                      onPress: () => move(i, 1),
                      disabled: i === pattern.length - 1,
                    },
                  ]
                : []),
              {
                label: flexible ? 'Remove workout' : 'Remove day',
                onPress: () => remove(i),
                destructive: true,
              },
            ]
            return (
              <View
                key={i}
                className={
                  'min-h-[52px] flex-row items-center gap-compact pl-[9px] ' +
                  (i ? 'border-t border-divider' : '')
                }
              >
                <Button
                  variant="ghost"
                  density="compact"
                  shape="control"
                  className="min-h-[52px] min-w-0 flex-1 flex-row justify-start gap-[9px]"
                  onPress={() => choose(flexible ? { type: 'week' } : { type: 'day', index: i })}
                  accessibilityLabel={label + ': ' + title}
                >
                  <View
                    className="size-[38px] shrink-0 items-center justify-center rounded-[13px] bg-raised"
                    aria-hidden
                  >
                    {flexible ? (
                      <Dumbbell size={17} color={colors.accent} aria-hidden />
                    ) : (
                      <UiText textRole="captionEmphasis">{i + 1}</UiText>
                    )}
                  </View>
                  <View className="min-w-0 flex-1">
                    <UiText textRole="bodyEmphasis">{title}</UiText>
                    <UiText textRole="caption">{summary}</UiText>
                  </View>
                </Button>
                <ActionMenu label={'Actions for ' + label} compact actions={actions} />
              </View>
            )
          })
        ) : (
          <View className="items-center p-card">{addAction}</View>
        )}
      </View>
      <CadenceOverlay
        open={addingDay}
        onOpenChange={setAddingDay}
        title="Add day"
        onClosed={() => {
          const next = afterAddDay.current
          afterAddDay.current = null
          next?.()
        }}
      >
        <Button
          variant="secondary"
          onPress={() => {
            afterAddDay.current = () => choose({ type: 'day', index: null })
            setAddingDay(false)
          }}
        >
          Choose workout
        </Button>
        <Button
          variant="surface"
          onPress={() => {
            setDay(null, 'REST')
            setAddingDay(false)
          }}
        >
          Rest day
        </Button>
      </CadenceOverlay>
      <RoutineEditorSheet
        open={!!picker && !loading}
        onOpenChange={(open) => {
          if (!open) setPicker(null)
        }}
        workouts={workouts}
        selected={picker?.selection ?? []}
        queryOnOpen={picker?.query}
        single={picker?.target.type === 'day'}
        context=""
        onCreateWorkout={goToWorkout}
        onApply={(selection) => {
          const valid = selection.filter((id) => workouts.some((workout) => workout.id === id))
          if (picker?.target.type === 'day') {
            if (valid[0]) setDay(picker.target.index, 'WORKOUT', valid[0])
          } else if (picker?.target.type === 'week') update(applyWorkoutSelection(pattern, valid))
        }}
      />
    </View>
  )
}
