import type { ApiExercise, CoachPrescription } from './api'

// ==========================================
// Workout Session Types (for active workouts)
// ==========================================

export interface DropEffort {
  weight: number | null
  reps: number | null
}

export interface DropSet {
  technique: 'drop-set'
  efforts: DropEffort[]
}

export interface Set {
  id: string
  reps: number | null
  weight: number | null
  target?: { weight: number; reps: number } | { seconds: number }
  completed: boolean
  amrap?: boolean
  rir?: number | null
  stagedSet?: DropSet | null
  setType?: 'warmup' | 'working'
  restTime?: number
  durationSeconds?: number | null // cardio interval
}

export interface Exercise extends ApiExercise {
  sessionId: string
  supersetGroup?: string
  coachPrescription?: CoachPrescription
  sets: Set[]
}
