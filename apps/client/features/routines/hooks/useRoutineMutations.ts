import type { RoutineWorkoutDraft } from '../../../lib/repositories/RoutineRepository'
import { useCallback } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import type { CreateRoutineRequest, UpdateRoutineRequest, Routine } from '../../../types/routine'
import type { ApiError } from '../../../types/api'
import { useProfileQueryKeys } from '../../../lib/hooks/useProfileQueryKeys'
import { useRoutineRepository } from '../../../lib/hooks/useRepository'

function toFriendlyError(err: unknown, fallback: string): string {
  if (err && typeof err === 'object' && 'status' in err) {
    const e = err as ApiError
    if (e.status === 409) {
      return 'A routine with this name already exists. Please choose a different name.'
    }
    if (e.status === 400) {
      return e.message || 'Invalid data. Please check the fields and try again.'
    }
    return e.message || fallback
  }
  return err instanceof Error ? err.message : fallback
}

export function useRoutineMutations() {
  const queryClient = useQueryClient()
  const repo = useRoutineRepository()
  const ownerKeys = useProfileQueryKeys()
  const invalidateRoutines = () => {
    queryClient.invalidateQueries({ queryKey: ownerKeys.routines.all })
  }

  const createMutation = useMutation({
    networkMode: 'always',
    mutationFn: ({
      payload,
      drafts,
    }: {
      payload: CreateRoutineRequest
      drafts?: RoutineWorkoutDraft[]
    }) => repo.create(payload, drafts),
    retry: false,
    onSuccess: invalidateRoutines,
  })

  const updateMutation = useMutation({
    networkMode: 'always',
    mutationFn: ({ routineId, payload }: { routineId: string; payload: UpdateRoutineRequest }) =>
      repo.update(routineId, payload),
    retry: false,
    onSuccess: invalidateRoutines,
  })

  const deleteMutation = useMutation({
    networkMode: 'always',
    mutationFn: (routineId: string) => repo.delete(routineId),
    retry: false,
    onSuccess: invalidateRoutines,
  })

  const createRoutine = async (
    payload: CreateRoutineRequest,
    drafts?: RoutineWorkoutDraft[]
  ): Promise<Routine | null> => {
    try {
      const routine = await createMutation.mutateAsync({ payload, drafts })
      if (drafts) queryClient.invalidateQueries({ queryKey: ownerKeys.workouts.all })
      if (payload.active) {
        queryClient.invalidateQueries({ queryKey: ownerKeys.routines.active() })
      }
      return routine
    } catch (e) {
      console.error('Failed to create routine:', e)
      return null
    }
  }

  const updateRoutine = async (
    routineId: string,
    payload: UpdateRoutineRequest
  ): Promise<Routine | null> => {
    try {
      const routine = await updateMutation.mutateAsync({ routineId, payload })
      if (payload.active !== undefined) {
        queryClient.invalidateQueries({ queryKey: ownerKeys.routines.active() })
      }
      return routine
    } catch (e) {
      console.error('Failed to update routine:', e)
      return null
    }
  }

  const deleteRoutine = async (routineId: string): Promise<boolean> => {
    try {
      await deleteMutation.mutateAsync(routineId)
      return true
    } catch (e) {
      console.error('Failed to delete routine:', e)
      return false
    }
  }

  const activateRoutine = async (routineId: string): Promise<Routine | null> => {
    return updateRoutine(routineId, { active: true })
  }

  const clearActiveRoutine = async (routineId: string): Promise<Routine | null> => {
    return updateRoutine(routineId, { active: false })
  }

  const currentError = createMutation.error ?? updateMutation.error ?? deleteMutation.error ?? null

  return {
    createRoutine,
    updateRoutine,
    deleteRoutine,
    activateRoutine,
    clearActiveRoutine,
    loading: createMutation.isPending || updateMutation.isPending || deleteMutation.isPending,
    error: currentError ? toFriendlyError(currentError, 'An error occurred') : null,
    clearError: useCallback(() => {
      createMutation.reset()
      updateMutation.reset()
      deleteMutation.reset()
    }, [createMutation, updateMutation, deleteMutation]),
  }
}
