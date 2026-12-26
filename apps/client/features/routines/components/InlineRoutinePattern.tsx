import { useMemo, useRef, useState } from 'react'
import { Keyboard, View } from 'react-native'
import { ActionMenu } from '../../../components/ui/ActionMenu'
import { Button, TextField, UiText } from '../../../components/ui/Controls'
import { CadenceOverlay } from '../../../components/ui/CadenceOverlay'
import { ChevronDown, Plus } from '../../../components/ui/icons'
import type { RoutineWorkoutDraft } from '../../../lib/repositories/RoutineRepository'
import type { Exercise, WorkoutExercise } from '../../../types/workout'
import { filterCollection } from '../../exercises/collection'
import ExerciseEditor from '../../exercises/components/ExerciseEditor'
import { ExerciseList } from '../../exercises/components/ExerciseList'
import { appendDraftSet, moveWorkoutExercise } from '../../workouts/workoutDraftUtils'
import { initialWorkout, withInitialTarget, type InlineDay } from '../inlineDraft'

export function InlineRoutinePattern({
  days,
  flexible,
  onChange,
}: {
  days: InlineDay[]
  flexible: boolean
  onChange: (days: InlineDay[]) => void
}) {
  const next = useRef(2)
  const [expanded, setExpanded] = useState(days[0]?.id)
  const [picker, setPicker] = useState<RoutineWorkoutDraft | null>(null)
  const [selection, setSelection] = useState<Exercise[]>([])
  const [search, setSearch] = useState('')
  const ids = useMemo(() => new Set(selection.map((ex) => ex.id)), [selection])
  const results = useMemo(() => {
    if (!picker) return []
    const existing = new Set(picker.exercises.map((ex) => ex.id))
    return filterCollection({ search, equipment: null, muscles: [] }).filter(
      (ex) => !existing.has(ex.id)
    )
  }, [picker, search])
  const patch = (workout: RoutineWorkoutDraft, changes: Partial<RoutineWorkoutDraft>) =>
    onChange(days.map((day) => (day?.id === workout.id ? { ...day, ...changes } : day)))
  const add = (copy?: RoutineWorkoutDraft) => {
    const workout = initialWorkout(next.current++, copy)
    onChange([...days, workout])
    setExpanded(workout.id)
  }
  const move = (index: number, delta: number) => {
    const updated = days.slice()
    updated.splice(index + delta, 0, ...updated.splice(index, 1))
    onChange(updated)
  }
  const count = days.filter(Boolean).length
  let number = 0
  return (
    <View className="gap-field">
      <View className="flex-row items-center justify-between">
        <UiText textRole="bodyEmphasis">{flexible ? 'Weekly workouts' : 'Cycle days'}</UiText>
        <UiText textRole="caption">
          {count} {count === 1 ? 'workout' : 'workouts'}
        </UiText>
      </View>
      {days.map((day, index) => {
        if (!day && flexible) return null
        number++
        const open = !!day && day.id === expanded
        const title = day ? day.name.trim() || 'Unnamed workout' : 'Rest day'
        const name = (flexible ? 'Workout ' : 'Day ') + number
        const exercises = day?.exercises ?? []
        const change = (list: WorkoutExercise[]) => {
          if (day) patch(day, { exercises: list })
        }
        return (
          <View
            key={day?.id ?? 'rest-' + index}
            className={
              'rounded-control border bg-surface px-field ' +
              (open ? 'border-accent pb-field' : 'border-transparent')
            }
          >
            <View className="flex-row items-center">
              <View className="size-7 items-center justify-center rounded-full bg-raised">
                <UiText textRole="captionEmphasis">{number}</UiText>
              </View>
              {day ? (
                <Button
                  variant="ghost"
                  density="compact"
                  className="min-w-0 flex-1 flex-row gap-compact"
                  accessibilityLabel={name + ', ' + title}
                  accessibilityState={{ expanded: open }}
                  onPress={() => setExpanded(open ? undefined : day.id)}
                >
                  <View className="min-w-0 flex-1">
                    <UiText textRole="bodyEmphasis" numberOfLines={1}>
                      {open ? 'Workout name' : title}
                    </UiText>
                    {!open && (
                      <UiText textRole="caption" numberOfLines={1}>
                        {exercises.map((e) => e.name).join(' · ') || 'Add exercises'}
                      </UiText>
                    )}
                  </View>
                  <View style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }}>
                    <ChevronDown size={16} aria-hidden />
                  </View>
                </Button>
              ) : (
                <UiText className="flex-1 pl-2" textRole="bodyMuted">
                  Rest day
                </UiText>
              )}
              <ActionMenu
                compact
                label={'Actions for ' + name}
                actions={[
                  ...(day ? [{ label: 'Duplicate workout', onPress: () => add(day) }] : []),
                  ...(!flexible
                    ? [
                        {
                          label: 'Move earlier',
                          disabled: index === 0,
                          onPress: () => move(index, -1),
                        },
                        {
                          label: 'Move later',
                          disabled: index === days.length - 1,
                          onPress: () => move(index, 1),
                        },
                      ]
                    : []),
                  {
                    label: day ? 'Remove workout' : 'Remove rest day',
                    destructive: true,
                    onPress: () => onChange(days.filter((_, i) => i !== index)),
                  },
                ]}
              />
            </View>
            {open && day && (
              <View className="gap-2">
                <TextField
                  accessibilityLabel={name + ' name'}
                  value={day.name}
                  maxLength={100}
                  onChangeText={(value) => patch(day, { name: value })}
                  placeholder="Workout name"
                />
                {exercises.map((exercise, i) => {
                  const setTargets = (sets: WorkoutExercise['sets']) =>
                    change(
                      exercises.map((item) => (item.id === exercise.id ? { ...item, sets } : item))
                    )
                  return (
                    <ExerciseEditor
                      key={exercise.id}
                      exercise={exercise}
                      initiallyExpanded={false}
                      canMoveUp={i > 0}
                      canMoveDown={i + 1 < exercises.length}
                      onUpdateSets={(_, sets) => setTargets(sets)}
                      onAddSet={(_, type) => setTargets(appendDraftSet(exercise, type))}
                      onRemoveSet={(_, n) => setTargets(exercise.sets.filter((_, j) => n !== j))}
                      onMove={(dir) => change(moveWorkoutExercise(exercises, i, dir))}
                      onRemove={() => change(exercises.filter((e) => e.id !== exercise.id))}
                    />
                  )
                })}
                {!!exercises.length && (
                  <UiText textRole="caption">Tap an exercise to change sets and targets.</UiText>
                )}
                <Button
                  shape="control"
                  density="compact"
                  onPress={() => {
                    Keyboard.dismiss()
                    setSelection([])
                    setSearch('')
                    setPicker(day)
                  }}
                >
                  Add exercises
                </Button>
              </View>
            )}
          </View>
        )
      })}
      <View className="flex-row gap-field">
        <Button
          className="flex-1 flex-row gap-2"
          variant="secondary"
          density="compact"
          accessibilityLabel="Add workout"
          onPress={() => add()}
        >
          <Plus size={16} aria-hidden />
          <UiText textRole="captionOnSecondary">Workout</UiText>
        </Button>
        {!flexible && (
          <Button
            className="flex-1 flex-row gap-2"
            variant="secondary"
            density="compact"
            accessibilityLabel="Add rest day"
            onPress={() => {
              onChange([...days, null])
              setExpanded(undefined)
            }}
          >
            <Plus size={16} aria-hidden />
            <UiText textRole="captionOnSecondary">Rest day</UiText>
          </Button>
        )}
      </View>
      <CadenceOverlay
        title="Add exercises"
        open={!!picker}
        onOpenChange={(open) => {
          if (!open) setPicker(null)
        }}
        snapPoints={[84]}
      >
        <TextField
          accessibilityLabel="Search exercises"
          placeholder="Search exercises"
          returnKeyType="search"
          value={search}
          onChangeText={setSearch}
        />
        <ExerciseList
          exercises={results}
          loading={false}
          error={null}
          selectedExerciseIds={ids}
          onExerciseSelect={(exercise) =>
            setSelection((current) =>
              current.some((e) => e.id === exercise.id)
                ? current.filter((e) => e.id !== exercise.id)
                : [...current, exercise]
            )
          }
        />
        <Button
          disabled={!selection.length}
          onPress={() => {
            if (picker)
              patch(picker, {
                exercises: [...picker.exercises, ...selection.map(withInitialTarget)],
              })
            setPicker(null)
          }}
        >
          {selection.length
            ? 'Add ' + selection.length + (selection.length === 1 ? ' exercise' : ' exercises')
            : 'Select exercises'}
        </Button>
      </CadenceOverlay>
    </View>
  )
}
