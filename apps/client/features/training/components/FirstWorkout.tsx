import { useRef, useState } from 'react'
import { View } from 'react-native'
import { useQueryClient } from '@tanstack/react-query'
import { Button, UiText } from '../../../components/ui/Controls'
import { exerciseCatalogById } from '../../../lib/data/exercises'
import { useProfileQueryKeys } from '../../../lib/hooks/useProfileQueryKeys'
import { useWorkoutRepository } from '../../../lib/hooks/useRepository'
import { getProfileScope, isCurrentProfile, LOCAL_PROFILE_OWNER } from '../../../lib/profileScope'
import type { ApiWorkout } from '../../../types/api'
import { useRunningWorkoutStore } from '../../workout-session/stores/runningWorkoutStore'
import { launchFacade } from '../../launch/launchFacade'

const starter = ['Bodyweight_Squat', 'Pushups', 'Butt_Lift_Bridge'].flatMap(
  (key) => exerciseCatalogById.get('local:exercise:' + key) ?? []
)

export function FirstWorkout({ onStart }: { onStart: (workout: ApiWorkout) => void }) {
  const repository = useWorkoutRepository()
  const queries = useQueryClient()
  const keys = useProfileQueryKeys()
  const lock = useRef(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  if (starter.length !== 3 || launchFacade.auth.getStartupPlan().kind !== 'local-profile')
    return null

  async function start() {
    const scope = getProfileScope()
    if (
      lock.current ||
      scope.ownerId !== LOCAL_PROFILE_OWNER ||
      useRunningWorkoutStore.getState().runningWorkout
    )
      return
    lock.current = true
    setBusy(true)
    setError(false)
    try {
      const workout = await repository.create(
        {
          title: 'Bodyweight starter',
          template: {
            exercises: starter.map((exercise) => ({
              exerciseId: exercise.id,
              reps: [8, 8],
              weight: [0, 0],
            })),
          },
        },
        starter
      )
      if (!isCurrentProfile(scope)) return
      void queries.invalidateQueries({ queryKey: keys.workouts.all })
      if (!useRunningWorkoutStore.getState().runningWorkout) onStart(workout)
    } catch {
      if (isCurrentProfile(scope)) setError(true)
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  return (
    <View className="gap-field rounded-card bg-featured p-card">
      <UiText textRole="featuredMeta">No equipment · 6 sets</UiText>
      <UiText textRole="featuredTitle" accessibilityRole="header">
        Bodyweight starter
      </UiText>
      <UiText textRole="featuredBody">{starter.map((item) => item.name).join(' · ')}</UiText>
      <UiText textRole="featuredMeta">
        Two sets of eight each. Save to Workouts and adjust as you train. No routine needed.
      </UiText>
      {error && (
        <UiText accessibilityRole="alert" textRole="featuredBody">
          Couldn’t start. Check Workouts before trying again.
        </UiText>
      )}
      <Button variant="featured" loading={busy} onPress={start}>
        Save and start workout
      </Button>
    </View>
  )
}
