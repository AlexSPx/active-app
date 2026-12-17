import { useRef, useState } from 'react'
import { ScrollView, View } from 'react-native'
import { useQueryClient } from '@tanstack/react-query'
import type { WorkoutRecord } from '../../../types/api'
import { Button, TextField, UiText } from '../../../components/ui/Controls'
import { CadenceOverlay } from '../../../components/ui/CadenceOverlay'
import { useProfileDatabase } from '../../../lib/db/ProfileSQLiteProvider'
import { useProfileQueryKeys } from '../../../lib/hooks/useProfileQueryKeys'
import { getProfileScope, isCurrentProfile } from '../../../lib/profileScope'
import { useSettingsStore } from '../../settings/stores/settingsStore'
import { displayLoad, canonicalLoad } from '../../../utils/load'
import {
  correctDeviceSet,
  editableExercise,
  reverseCorrection,
  type Correction,
} from '../correction'

export function CorrectSet({ record, onClose }: { record: WorkoutRecord; onClose: () => void }) {
  const db = useProfileDatabase()
  const keys = useProfileQueryKeys()
  const queries = useQueryClient()
  const [scope] = useState(getProfileScope)
  const preferred = useSettingsStore((s) => s.bodyWeightUnit)
  const [unit] = useState(preferred)
  const [edit, setEdit] = useState<Correction | null>(null)
  const [undo, setUndo] = useState<Correction | null>(null)
  const [weight, setWeight] = useState('')
  const [reps, setReps] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  const lock = useRef(false)
  const load = (kg: number) => String(displayLoad(kg, unit))
  const summary = (pair: Correction['before']) => `${load(pair.weight)} ${unit} × ${pair.reps}`
  const after = {
    weight:
      edit && weight === load(edit.before.weight)
        ? edit.before.weight
        : (canonicalLoad(Number(weight.replace(',', '.')), unit) ?? NaN),
    reps: Number(reps),
  }
  const valid =
    edit &&
    /^\d+(?:[.,]\d+)?$/.test(weight) &&
    /^\d+$/.test(reps) &&
    Number.isSafeInteger(after.reps) &&
    after.reps > 0 &&
    Number.isFinite(after.weight * after.reps) &&
    (after.weight !== edit.before.weight || after.reps !== edit.before.reps)
  async function apply(change: Correction, undoing = false) {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    setError(false)
    try {
      await correctDeviceSet(db, scope, change)
      if (!isCurrentProfile(scope)) return
      setUndo(undoing ? null : reverseCorrection(change))
      setEdit(null)
      await queries.invalidateQueries({ queryKey: keys.records.all })
      if (undoing) onClose()
    } catch {
      setError(true)
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  return (
    <CadenceOverlay
      open
      title="Correct a set"
      dismissible={!busy}
      onOpenChange={(open) => {
        if (!open && !busy) onClose()
      }}
    >
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerClassName="gap-field">
        {error && (
          <UiText accessibilityRole="alert" textRole="bodyDestructive">
            Couldn’t change this set. Reopen the record and check that it’s saved only on this
            device.
          </UiText>
        )}
        {undo ? (
          <>
            <UiText textRole="bodyEmphasis" accessibilityLiveRegion="polite">
              Saved · {summary(undo.after)} → {summary(undo.before)}
            </UiText>
            <Button variant="secondary" loading={busy} onPress={() => void apply(undo, true)}>
              Undo correction
            </Button>
          </>
        ) : edit ? (
          <>
            <UiText textRole="bodyEmphasis">
              {record.exerciseRecords[edit.exerciseIndex]?.exerciseName} · Set {edit.setIndex + 1}
            </UiText>
            <View className="flex-row gap-field">
              <View className="flex-1">
                <UiText textRole="caption">Weight ({unit})</UiText>
                <TextField
                  accessibilityLabel={'Weight in ' + unit}
                  keyboardType="decimal-pad"
                  maxLength={9}
                  value={weight}
                  onChangeText={setWeight}
                />
              </View>
              <View className="flex-1">
                <UiText textRole="caption">Reps</UiText>
                <TextField
                  accessibilityLabel="Reps"
                  keyboardType="number-pad"
                  maxLength={5}
                  value={reps}
                  onChangeText={setReps}
                />
              </View>
            </View>
            <UiText textRole="bodyMuted">
              {valid
                ? `${summary(edit.before)} → ${summary(after)}`
                : 'Enter a new weight or a positive whole number of reps.'}
            </UiText>
            <Button disabled={!valid} loading={busy} onPress={() => void apply({ ...edit, after })}>
              Save correction
            </Button>
            <Button disabled={busy} variant="ghost" onPress={() => setEdit(null)}>
              Choose another set
            </Button>
          </>
        ) : (
          <>
            <UiText textRole="bodyMuted">
              Changes this device record and progress, not the workout template. Choose a strength
              set.
            </UiText>
            {record.exerciseRecords.map(
              (exercise, i) =>
                editableExercise(exercise) && (
                  <View key={i}>
                    <UiText textRole="bodyEmphasis">
                      {i + 1}. {exercise.exerciseName}
                    </UiText>
                    {exercise.reps.map((count, j) => {
                      const before = { weight: exercise.weight[j], reps: count }
                      return (
                        <Button
                          key={j}
                          variant="ghost"
                          className="items-start"
                          onPress={() => {
                            if (!record.id || !exercise.exerciseId) return
                            setEdit({
                              recordId: record.id,
                              exerciseId: exercise.exerciseId,
                              exerciseIndex: i,
                              setIndex: j,
                              before,
                              after: before,
                            })
                            setWeight(load(before.weight))
                            setReps(String(before.reps))
                          }}
                        >
                          Set {j + 1}
                          {exercise.warmupSetIndices?.includes(j) ? ' · Warm-up' : ''} ·{' '}
                          {summary(before)}
                        </Button>
                      )
                    })}
                  </View>
                )
            )}
          </>
        )}
        <Button variant="ghost" disabled={busy} onPress={onClose}>
          {undo ? 'Done' : 'Cancel'}
        </Button>
      </ScrollView>
    </CadenceOverlay>
  )
}
