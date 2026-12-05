import { create } from 'zustand'
import type { WorkoutExercise } from '../../../types/workout'

import { removeWorkoutExercise } from '../../../utils/workoutSupersets'

type WorkoutState = {
  selectedExercises: WorkoutExercise[]
  setExercises: (exercises: WorkoutExercise[]) => void
  addExercise: (e: WorkoutExercise) => void
  removeExercise: (id: string) => void
  clearExercises: () => void
  updateExerciseSets: (
    exerciseId: string,
    sets: { reps: number | null; weight: number | null; durationSeconds?: number | null }[]
  ) => void
  addSetToExercise: (exerciseId: string) => void
  removeSetFromExercise: (exerciseId: string, setIndex: number) => void
  reset: () => void
}

export const useWorkoutStore = create<WorkoutState>((set) => ({
  selectedExercises: [],
  setExercises: (exercises) => set({ selectedExercises: exercises }),
  addExercise: (e) => {
    console.log('Adding exercise:', e.name)
    set((state) => ({
      selectedExercises: [...state.selectedExercises, e],
    }))
  },
  removeExercise: (id) => {
    console.log('Removing exercise:', id)
    set((state) => ({
      selectedExercises: removeWorkoutExercise(state.selectedExercises, id),
    }))
  },
  clearExercises: () => set({ selectedExercises: [] }),
  updateExerciseSets: (exerciseId, sets) =>
    set((state) => ({
      selectedExercises: state.selectedExercises.map((ex) =>
        ex.id === exerciseId ? { ...ex, sets } : ex
      ),
    })),
  addSetToExercise: (exerciseId) =>
    set((state) => ({
      selectedExercises: state.selectedExercises.map((ex) =>
        ex.id === exerciseId
          ? {
              ...ex,
              sets: [
                ...ex.sets,
                ex.category === 'CARDIO'
                  ? { reps: null, weight: null, durationSeconds: 0 }
                  : { reps: null, weight: null },
              ],
            }
          : ex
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
