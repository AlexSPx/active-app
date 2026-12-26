import { create } from 'zustand'
import type { WorkoutDraftSetType, WorkoutExercise, WorkoutSet } from '../../../types/workout'
import { appendDraftSet } from '../workoutDraftUtils'
import { normalizeSupersetGroups } from '../supersets'

type EditWorkoutState = {
  selectedExercises: WorkoutExercise[]
  setExercises: (exercises: WorkoutExercise[]) => void
  addExercise: (e: WorkoutExercise) => void
  removeExercise: (id: string) => void
  clearExercises: () => void
  updateExerciseSets: (exerciseId: string, sets: WorkoutSet[]) => void
  addSetToExercise: (exerciseId: string, setType?: WorkoutDraftSetType) => void
  removeSetFromExercise: (exerciseId: string, setIndex: number) => void
  reset: () => void
}

export const useEditWorkoutStore = create<EditWorkoutState>((set) => ({
  selectedExercises: [],
  setExercises: (exercises) => set({ selectedExercises: normalizeSupersetGroups(exercises) }),
  addExercise: (e) =>
    set((state) => ({
      selectedExercises: normalizeSupersetGroups([...state.selectedExercises, e]),
    })),
  removeExercise: (id) =>
    set((state) => ({
      selectedExercises: normalizeSupersetGroups(
        state.selectedExercises.filter((e) => e.id !== id)
      ),
    })),
  clearExercises: () => set({ selectedExercises: [] }),
  updateExerciseSets: (exerciseId, sets) =>
    set((state) => ({
      selectedExercises: state.selectedExercises.map((ex) =>
        ex.id === exerciseId ? { ...ex, sets } : ex
      ),
    })),
  addSetToExercise: (exerciseId, setType) =>
    set((state) => ({
      selectedExercises: state.selectedExercises.map((ex) =>
        ex.id === exerciseId ? { ...ex, sets: appendDraftSet(ex, setType) } : ex
      ),
    })),
  removeSetFromExercise: (exerciseId, setIndex) =>
    set((state) => ({
      selectedExercises: state.selectedExercises.map((ex) =>
        ex.id === exerciseId && ex.sets.length > 1
          ? { ...ex, sets: ex.sets.filter((_, i) => i !== setIndex) }
          : ex
      ),
    })),
  reset: () => set({ selectedExercises: [] }),
}))
