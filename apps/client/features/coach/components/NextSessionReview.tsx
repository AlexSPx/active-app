import { useEffect, useMemo, useRef, useState } from 'react'
import { View } from 'react-native'
import { useQueryClient } from '@tanstack/react-query'
import { Button, TextField, UiText } from '../../../components/ui/Controls'
import { useProfileDatabase } from '../../../lib/db/ProfileSQLiteProvider'
import { getProfileScope, isCurrentProfile } from '../../../lib/profileScope'
import { queryKeys } from '../../../lib/queryKeys'
import {
  CoachLibraryRepository,
  type SessionReview,
} from '../../../lib/repositories/CoachLibraryRepository'
import { canonicalLoad, displayLoad, type LoadUnit } from '../../../utils/load'
import { reviewNextSession, type ProgressionInputs } from '../../../../../coach/src/nextSession'

type Props = { recordId: string; workoutId: string; unit: LoadUnit }

const reasons = {
  too_hard: 'Repeat the target. You had fewer than two reps left on a set.',
  below_target: 'Repeat the target. At least one set fell short of the rep goal.',
  add_rep: 'You had at least two reps left. Aim for one more rep on your lowest set.',
  need_effort: 'How many more clean reps could you have done on your hardest set?',
  need_weight:
    'You reached the rep goal with room to spare. Enter the next available weight to check the increase.',
  large_jump: 'That jump exceeds 15%. Keep the current weight.',
  increase: 'You reached the rep goal with at least two reps left. Try the higher weight.',
}

export default function NextSessionReview({ recordId, workoutId, unit }: Props) {
  const db = useProfileDatabase()
  const repo = useMemo(() => new CoachLibraryRepository(db), [db])
  const client = useQueryClient()
  const [review, setReview] = useState<SessionReview | null>(null)
  const [fields, setFields] = useState<Record<number, { effort?: string; weight?: string }>>({})
  const [status, setStatus] = useState<'ready' | 'saving' | 'saved' | 'error'>('ready')
  const saving = useRef(false)
  useEffect(() => {
    let active = true
    const scope = getProfileScope()
    void repo
      .sessionReview(recordId, workoutId, scope)
      .then((result) => {
        if (!active || !result || !isCurrentProfile(scope)) return
        if (reviewNextSession(result.template, result.records).length) setReview(result)
      })
      .catch(() => {
        // A malformed or unavailable template must never interrupt the completion recap.
      })
    return () => {
      active = false
    }
  }, [repo, recordId, workoutId])

  if (!review || !isCurrentProfile(review.scope)) return null
  const inputs: ProgressionInputs = {}
  for (const [index, { effort, weight }] of Object.entries(fields)) {
    const next =
      weight && /^\d+([.,]\d{1,2})?$/.test(weight) ? Number(weight.replace(',', '.')) : null
    inputs[Number(index)] = {
      reserve: effort && /^\d+$/.test(effort) ? Number(effort) : undefined,
      nextKg: canonicalLoad(next, unit) ?? undefined,
    }
  }
  const items = reviewNextSession(review.template, review.records, inputs)
  const count = items.filter((item) => item.updated).length
  const describe = (kg: number, reps: number[]) =>
    `${displayLoad(kg, unit)} ${unit} × ${reps.join(', ')} reps`
  const apply = async () => {
    if (saving.current || !isCurrentProfile(review.scope)) return
    saving.current = true
    setStatus('saving')
    try {
      await repo.applyProgression(review, inputs)
      if (!isCurrentProfile(review.scope)) return
      setStatus('saved')
      const keys = queryKeys.forOwner(review.scope.ownerId)
      void client.invalidateQueries({ queryKey: keys.workouts.all })
      void client.invalidateQueries({ queryKey: keys.routines.all })
    } catch {
      setStatus('error')
    }
  }
  return (
    <View className="gap-field rounded-card bg-raised p-3">
      <UiText textRole="cardTitle" accessibilityRole="header">
        Coach · Next session
      </UiText>
      {items.map(
        ({
          index,
          name,
          kg,
          completed,
          targetKg,
          targetReps,
          decision,
          needsWeight,
          needsEffort,
          updated,
        }) => {
          const field = fields[index] ?? {}
          return (
            <View key={index} className="gap-1">
              <UiText textRole="bodyEmphasis">{name}</UiText>
              <UiText textRole="caption">Today · {describe(kg, completed)}</UiText>
              <UiText textRole="bodyEmphasis">Next · {describe(targetKg, targetReps)}</UiText>
              <UiText textRole="rowSummary">
                {status === 'saved' && !updated ? 'Saved targets unchanged.' : reasons[decision]}
              </UiText>
              {status === 'ready' && needsEffort && (
                <TextField
                  accessibilityLabel={`${name} reps in reserve`}
                  placeholder="Reps left on hardest set (0–20)"
                  keyboardType="number-pad"
                  maxLength={2}
                  value={field.effort ?? ''}
                  invalid={!!field.effort && decision === 'need_effort'}
                  onChangeText={(effort) => setFields({ ...fields, [index]: { ...field, effort } })}
                />
              )}
              {status === 'ready' && needsWeight && (
                <TextField
                  accessibilityLabel={`${name} next available weight in ${unit}`}
                  placeholder={`Next available weight (${unit})`}
                  keyboardType="decimal-pad"
                  maxLength={8}
                  value={field.weight ?? ''}
                  invalid={!!field.weight && decision === 'need_weight'}
                  onChangeText={(weight) => setFields({ ...fields, [index]: { ...field, weight } })}
                />
              )}
              {!!updated && (
                <UiText textRole="caption">
                  {status === 'saved' ? 'Saved' : 'Proposed change'}
                </UiText>
              )}
            </View>
          )
        }
      )}
      {status === 'error' ? (
        <UiText accessibilityLiveRegion="polite">
          Couldn’t update targets. Check the saved workout before trying again.
        </UiText>
      ) : status === 'saved' ? (
        <UiText accessibilityLiveRegion="polite">Targets updated for the next session.</UiText>
      ) : (
        count > 0 && (
          <Button disabled={status === 'saving'} onPress={apply}>
            {status === 'saving'
              ? 'Updating…'
              : `Update ${count} ${count === 1 ? 'exercise' : 'exercises'} in saved workout`}
          </Button>
        )
      )}
    </View>
  )
}
