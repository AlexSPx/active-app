import { toISODate } from '../../../utils/date'
import { createElement, useEffect, useLayoutEffect, useState } from 'react'
import { Alert, Platform, Switch, View } from 'react-native'
import { useNavigation, router } from 'expo-router'
import { usePreventRemove } from 'expo-router/react-navigation'
import DateTimePicker from '@react-native-community/datetimepicker'
import { Button, TextField, UiText } from '../../../components/ui/Controls'
import type { RoutinePatternItem, RoutineType } from '../../../types/routine'
import { useWorkouts } from '../../workouts'
import { syncEngine } from '../../../lib/sync'
import { routineValidation, switchPatternDraft, type RoutineDraft } from '../routineDraft'
import { BackHeaderButton } from '../../../navigation/BackHeaderButton'
import { useCadenceColors } from '../../../components/ui/useCadenceColors'
import {
  GuidedCreationFrame,
  GuidedDetailsBack,
  GuidedNotes,
} from '../../../components/ui/GuidedCreation'
import { useGuidedCreation } from '../../../navigation/useGuidedCreation'
import { GuidedRoutinePattern } from './GuidedRoutinePattern'

interface RoutineFormProps {
  initialValues?: RoutineDraft
  loading: boolean
  error: string | null
  onClearError?: () => void
  onSave: (data: RoutineDraft) => Promise<boolean>
}

export function RoutineForm({
  initialValues,
  loading,
  error,
  onClearError,
  onSave,
}: RoutineFormProps) {
  const isEditing = !!initialValues
  const navigation = useNavigation()
  const colors = useCadenceColors()
  const { workouts, loading: loadingWorkouts } = useWorkouts()
  const [initial] = useState<RoutineDraft>(
    () =>
      initialValues ?? {
        name: '',
        description: '',
        routineType: 'SEQUENTIAL',
        pattern: [],
        active: false,
        startDate: new Date(),
      }
  )
  const [data, setData] = useState(initial)
  const [drafts, setDrafts] = useState<Record<RoutineType, RoutinePatternItem[] | null>>({
    SEQUENTIAL: initial.routineType === 'SEQUENTIAL' ? initial.pattern : null,
    WEEKLY_COMPLETION: initial.routineType === 'WEEKLY_COMPLETION' ? initial.pattern : null,
  })
  const [dateOpen, setDateOpen] = useState(false)
  const [saved, setSaved] = useState(false)
  const [discarded, setDiscarded] = useState(false)
  const [saving, setSaving] = useState(false)
  const dirty =
    JSON.stringify(data) !== JSON.stringify(initial) ||
    Object.entries(drafts).some(
      ([type, pattern]) => type !== initial.routineType && !!pattern?.length
    )
  const busy = loading || saving
  const guided = useGuidedCreation(true, busy)
  const issue = routineValidation(
    {
      ...data,
      pattern: data.pattern.map((day) => ({
        ...day,
        workoutId: day.workoutId ? syncEngine.resolveId('workouts', day.workoutId) : null,
      })),
    },
    workouts.map((workout) => workout.id)
  )
  const update = <K extends keyof RoutineDraft>(key: K, value: RoutineDraft[K]) => {
    onClearError?.()
    setSaved(false)
    setData((current) => ({ ...current, [key]: value }))
  }

  usePreventRemove((dirty || busy) && !saved && !discarded, ({ repeat }) => {
    if (busy) return
    Alert.alert(
      'Discard this routine?',
      'Your unsaved name, notes, and training pattern will be discarded.',
      [
        { text: 'Keep editing', style: 'cancel' },
        {
          text: 'Discard routine',
          style: 'destructive',
          onPress: () => {
            setDiscarded(true)
            repeat()
          },
        },
      ]
    )
  })

  useLayoutEffect(() => {
    navigation.setOptions({
      title: '',
      headerBackTitle: 'Routines',
      headerBackVisible: false,
      headerLeft: () =>
        guided.step === 2 ? (
          <GuidedDetailsBack onPress={() => guided.change(1)} disabled={busy} />
        ) : (
          <BackHeaderButton label="Routines" fallback="/(tabs)/(workouts)/routines" />
        ),
      headerRight: () => (
        <Button variant="ghost" density="compact" disabled={busy} onPress={() => router.back()}>
          <UiText textRole="captionEmphasis">Cancel</UiText>
        </Button>
      ),
    })
  }, [navigation, busy, guided.step, guided.change])

  useEffect(() => {
    if (saved) router.back()
  }, [saved])

  const changeType = (type: RoutineType) => {
    if (type === data.routineType) return
    onClearError?.()
    setSaved(false)
    const next = switchPatternDraft(drafts, data.routineType, data.pattern, type)
    setDrafts(next)
    setData((current) => ({ ...current, routineType: type, pattern: next[type] ?? [] }))
  }

  const save = async () => {
    if (issue || busy || loadingWorkouts) return
    onClearError?.()
    setSaving(true)
    try {
      if (await onSave({ ...data, name: data.name.trim() })) setSaved(true)
    } finally {
      setSaving(false)
    }
  }

  const details = guided.step === 1
  const nameIssue = data.name.trim() ? null : 'Enter a routine name.'
  const advance = () => {
    if (nameIssue) guided.setAttempted(true)
    else guided.change(2)
  }
  const changeActive = (active: boolean) => {
    if (!active) setDateOpen(false)
    update('active', active)
  }
  const dateLabel = 'Start date, ' + data.startDate.toLocaleDateString()

  return (
    <GuidedCreationFrame
      step={guided.step}
      stepLabel={details ? 'Details' : 'Training plan'}
      title={
        details
          ? isEditing
            ? 'Edit routine'
            : 'Create routine'
          : isEditing
            ? 'Edit training plan'
            : 'Build your routine'
      }
      action={
        details
          ? 'Next: Training plan'
          : data.active
            ? 'Save & set active'
            : isEditing
              ? 'Save changes'
              : 'Save routine'
      }
      onAction={() => {
        if (details) advance()
        else if (issue) guided.setAttempted(true)
        else void save()
      }}
      issue={guided.attempted ? (details ? nameIssue : issue) : null}
      saving={busy}
      disabled={!details && loadingWorkouts}
    >
      {!!error && (
        <UiText textRole="bodyDestructive" accessibilityRole="alert">
          {error}
        </UiText>
      )}
      {details ? (
        <>
          <View className="gap-compact">
            <UiText textRole="bodyEmphasis">Routine name</UiText>
            <TextField
              accessibilityLabel="Routine name"
              value={data.name}
              onChangeText={(name) => update('name', name)}
              placeholder="e.g. Strength week"
              maxLength={100}
              returnKeyType="next"
              onSubmitEditing={advance}
            />
          </View>
          <View className="gap-compact">
            <UiText textRole="bodyEmphasis" accessibilityRole="header">
              Training pattern
            </UiText>
            <View
              className="flex-row gap-compact rounded-full bg-surface p-compact"
              accessibilityRole="radiogroup"
              accessibilityLabel="Routine pattern type"
            >
              {(
                [
                  ['SEQUENTIAL', 'Repeating cycle'],
                  ['WEEKLY_COMPLETION', 'Flexible week'],
                ] as const
              ).map(([type, label]) => {
                const selected = type === data.routineType
                return (
                  <Button
                    key={type}
                    variant={selected ? 'primary' : 'ghost'}
                    shape="pill"
                    density="compact"
                    className="min-w-0 flex-1"
                    accessibilityRole="radio"
                    accessibilityLabel={label}
                    accessibilityState={{ checked: selected }}
                    onPress={() => changeType(type)}
                  >
                    <UiText
                      textRole={selected ? 'captionOnAccent' : 'bodyEmphasis'}
                      className="text-center"
                    >
                      {label}
                    </UiText>
                  </Button>
                )
              })}
            </View>
            <UiText textRole="caption">
              {data.routineType === 'SEQUENTIAL'
                ? 'Repeat training and rest days in order.'
                : 'Complete these workouts each week, in any order.'}
            </UiText>
          </View>
          <GuidedNotes
            value={data.description ?? ''}
            onChange={(notes) => update('description', notes)}
            limit={500}
            label="Routine notes, optional"
          />
        </>
      ) : (
        <>
          <GuidedRoutinePattern
            pattern={data.pattern}
            flexible={data.routineType === 'WEEKLY_COMPLETION'}
            onChange={(pattern) => update('pattern', pattern)}
          />
          <View className="min-h-action flex-row items-center justify-between gap-field rounded-control bg-surface px-field">
            <UiText textRole="bodyEmphasis" className="min-w-0 flex-1">
              Set as active routine
            </UiText>
            <Switch
              value={data.active}
              onValueChange={changeActive}
              accessibilityLabel="Set as active routine"
              trackColor={{ false: colors.divider, true: colors.accent }}
              thumbColor={data.active ? colors.onAccent : colors.background}
            />
          </View>
          {data.active && (
            <View className="gap-compact">
              <UiText textRole="bodyEmphasis">Start date</UiText>
              {Platform.OS === 'web' ? (
                createElement('input', {
                  type: 'date',
                  'aria-label': 'Start date',
                  value: toISODate(data.startDate),
                  onChange: (event: { target: { value: string } }) => {
                    const value = event.target.value
                    const next = new Date(value + 'T12:00:00')
                    if (value && !Number.isNaN(next.valueOf())) update('startDate', next)
                  },
                  style: {
                    minHeight: 44,
                    boxSizing: 'border-box',
                    width: '100%',
                    border: '1px solid ' + colors.divider,
                    borderRadius: 14,
                    padding: '0 12px',
                    color: colors.foreground,
                    backgroundColor: colors.background,
                  },
                })
              ) : (
                <>
                  <Button
                    variant="surface"
                    accessibilityLabel={dateLabel}
                    onPress={() => setDateOpen((open) => !open)}
                  >
                    {data.startDate.toLocaleDateString()}
                  </Button>
                  {dateOpen && (
                    <DateTimePicker
                      value={data.startDate}
                      mode="date"
                      accentColor={colors.accent}
                      textColor={colors.foreground}
                      onChange={(_, date) => {
                        if (Platform.OS === 'android') setDateOpen(false)
                        if (date) update('startDate', date)
                      }}
                    />
                  )}
                </>
              )}
            </View>
          )}
        </>
      )}
    </GuidedCreationFrame>
  )
}
