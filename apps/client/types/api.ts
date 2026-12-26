import type { Exercise, workoutDropSetSchema } from '../lib/schemas/api'
import type { z } from 'zod'
import type { WorkoutBannerId } from './workoutBanner'

// ==========================================
// API Types - All API-related interfaces
// ==========================================

// Exercise Types
export type ApiExercise = Exercise

// Authentication Types
export interface LoginRequest {
  email: string
  password: string
}

export interface RegisterRequest {
  email: string
  username: string
  firstName: string
  lastName: string
  password: string
  timezone?: string
  notificationFrequency?: number
  measurements?: UserMeasurements
  registrationCompleted: boolean
}

export interface LoginResponse {
  token: string
  refreshToken: string
}

export interface UserStreak {
  currentStreak: number
  longestStreak: number
  nextWorkoutId: string | null
  nextWorkoutDeadline: string | null // ISO string (LocalDate on server)
  streakFreezeCount: number
  lastWorkoutCountedDate: string | null // ISO string (LocalDate on server)
  weeklyCompletedWorkoutIds: string[]
  currentWeekStart: string | null // ISO string (LocalDate on server)
}

export interface User {
  id: string
  email: string
  username: string
  firstName: string
  lastName: string
  createdAt: string
  timezone: string | null
  activeRoutineId?: string | null
  streak?: UserStreak
  measurements?: UserMeasurements | null
  registrationCompleted: boolean
  notificationPreferences?: UserNotifications | null
  /** Local-only cadence used while the native app runs without an account backend. */
  notificationFrequency?: number
  profileVersion?: number
}

export interface UserNotifications {
  emailNotificationsEnabled: boolean
  schedule: string[]
}

export interface UserMeasurements {
  weightKg: number | null
  heightCm: number | null
}

export interface UpdateUserRequest {
  baseVersion?: number
  username?: string
  firstName?: string
  lastName?: string
  email?: string
  timezone?: string
  measurements?: UserMeasurements
  notificationFrequency?: number
  registrationCompleted?: boolean
}

// Muscle Group enum matching backend MuscleGroup
export type MuscleGroup =
  | 'ABDOMINALS'
  | 'ABDUCTORS'
  | 'ADDUCTORS'
  | 'BICEPS'
  | 'CALVES'
  | 'CHEST'
  | 'FOREARMS'
  | 'GLUTES'
  | 'HAMSTRINGS'
  | 'LATS'
  | 'LOWER_BACK'
  | 'MIDDLE_BACK'
  | 'NECK'
  | 'QUADRICEPS'
  | 'SHOULDERS'
  | 'TRAPS'
  | 'TRICEPS'

// Workout Template Types (Server Request/Response)
export type CoachPrescription = {
  sets: (
    | { kind: 'timed'; durationSeconds: number }
    | {
        kind: 'strength'
        repetitions: number
        load: { kind: 'bodyweight' } | { kind: 'kilograms'; value: number }
      }
  )[]
  guidance?: {
    effort?: { kind: 'rpe' | 'reps_in_reserve'; value: number }
    restSeconds?: number
    repetitionsRange?: { min: number; max: number }
    cues?: string[]
    progression?: string
  }
}

export type WorkoutDropSet = z.infer<typeof workoutDropSetSchema>

export interface ApiWorkoutExercise {
  dropSets?: WorkoutDropSet[]
  exerciseId: string
  exerciseTitle: string
  notes?: string | null
  /** Device-local superset grouping identifier. Persisted in local SQLite & backups, not sent to strict v1 remote API. */
  supersetGroup?: string
  coachPrescription?: CoachPrescription
  reps: number[]
  weight: number[]
  warmupSetIndices?: number[]
  amrapSetIndices?: number[]
  durationSeconds?: number[] | null
  category: ApiExercise['category']
  equipment?: ApiExercise['equipment']
  primaryMuscles?: string[]
  secondaryMuscles?: string[]
}

export interface ApiWorkoutTemplate {
  /** Device-only artwork. Included in backups, never sent to the server. */
  bannerId?: WorkoutBannerId
  id: string
  exercises: ApiWorkoutExercise[]
  coachSchedule?: {
    preparation: { kind: 'warmup' | 'cooldown'; description: string; durationSeconds: number }[]
    estimatedSeconds: number
    transitionSeconds: number
  }
  createdAt: string
  updatedAt: string
}

export interface ApiWorkout {
  id: string
  title: string
  notes?: string | null
  createdAt: string
  updatedAt: string
  workoutTemplate: ApiWorkoutTemplate
  version?: number
}

// Workout Creation Request Types
export interface TemplateExercise {
  dropSets?: WorkoutDropSet[]
  exerciseId: string
  // Strength training fields
  reps?: number[]
  weight?: number[]
  // Cardio/Time-based fields
  warmupSetIndices?: number[]
  amrapSetIndices?: number[]
  durationSeconds?: number[]
  // Common fields
  notes?: string
}

export interface CreateWorkoutTemplateRequest {
  exercises: TemplateExercise[]
}

export interface CreateWorkoutRequest {
  title: string
  notes?: string
  template: CreateWorkoutTemplateRequest
}

export interface UpdateWorkoutRequest {
  baseVersion?: number
  title?: string
  notes?: string | null
  // If template is provided, it must be complete
  template?: CreateWorkoutTemplateRequest
}

// Workout Record Types (Completed Workouts)
export interface RecordedDropSet {
  setIndex: number
  technique: 'drop-set'
  efforts: { weight: number; reps: number; restSeconds?: number | null }[]
}

/** Local snapshot. Round numbers keep their original positions when sets are skipped. */
export interface RecordedSuperset {
  letter: string
  position: number
  rounds: number[]
}

export interface ExerciseRecord {
  superset?: RecordedSuperset
  exerciseName?: string
  /** Local set metadata. Missing indices mean the old record has unknown set types. */
  warmupSetIndices?: number[]
  /** Zero-based occurrence in the session, including earlier skipped exercises. */
  occurrence?: number
  stagedSets?: RecordedDropSet[]
  rir?: (number | null)[]
  amrapSetIndices?: number[]
  exerciseId: string
  reps: number[]
  weight: number[] // in kg
  durationSeconds?: number[] // for cardio exercises, in seconds
  notes?: string // optional notes for the exercise
}

export interface WorkoutRecordRequest {
  notes?: string
  workoutId: string
  exerciseRecords: ExerciseRecord[]
  // LocalDateTime without timezone, e.g., '2025-08-25T14:30:00'
  startTime: string
}

export interface WorkoutRecordExercise {
  superset?: RecordedSuperset
  /** Local set metadata. Missing indices mean the old record has unknown set types. */
  warmupSetIndices?: number[]
  /** Zero-based occurrence in the session, including earlier skipped exercises. */
  occurrence?: number
  stagedSets?: RecordedDropSet[]
  rir?: (number | null)[]
  amrapSetIndices?: number[]
  exerciseId?: string
  exerciseName: string
  reps: number[]
  weight: number[]
  durationSeconds?: number[] | null
  notes?: string | null
  // Achievement fields (populated when a new PR is achieved for this exercise)
  achievedOneRmValue?: number | null // estimated 1RM in kg
  achievedOneRmSetIndex?: number | null // zero-based set index that achieved 1RM
  achievedTotalVolumeValue?: number | null // total volume PR in kg across all sets
}

export interface WorkoutRecord {
  id: string | null
  workoutId: string | null
  workoutTitle: string
  notes?: string | null
  createdAt: string
  // Local responses normalize this to ISO-8601; API payloads may use LocalDateTime.
  startTime?: string
  exerciseRecords: WorkoutRecordExercise[]
}

// Streak update types
export type StreakUpdateStatus =
  | 'CONTINUED'
  | 'STARTED'
  | 'WRONG_WORKOUT'
  | 'BROKEN_RESET'
  | 'WEEKLY_PROGRESS' // Workout counted towards weekly goal, but week not yet complete

export interface StreakUpdateResponse {
  status: StreakUpdateStatus
  currentStreak: number
  longestStreak: number
  nextWorkoutId: string | null
  // ISO date string (LocalDate on server); keep as string client-side
  nextWorkoutDeadline: string | null
  streakFreezeCount: number
  // Weekly completion fields (only present for WEEKLY_COMPLETION routines)
  weeklyCompletedWorkoutIds?: string[] // Workout IDs completed this week
  weeklyWorkoutsRequired?: number // Total workouts needed for the week
}

// Response shape from recording a workout
export interface WorkoutRecordResponse {
  workoutRecord: WorkoutRecord
  streakUpdate: StreakUpdateResponse
}

/** A workout record saved locally before any server response is available. */
export interface LocalWorkoutRecordingResult {
  kind: 'local'
  workoutRecord: WorkoutRecord
}

// TODO: Harmonize with WorkoutRecordExercise
// Exercise Log Types
export interface ExerciseLogResponse {
  exerciseRecordId: string
  exerciseId: string
  exerciseName: string
  createdAt: string // ISO string format

  // Strength training fields
  reps: number[]
  weight: number[]

  // Cardio/Time-based fields
  durationSeconds?: number[]

  // Common fields
  notes?: string

  // Achievement fields (only present when this record set a new PR)
  achievedOneRmValue?: number // estimated 1RM in kg
  achievedOneRmSetIndex?: number // zero-based set index that achieved 1RM
  achievedTotalVolumeValue?: number // total volume in kg across all sets
}

// Error Types
export interface ApiError extends Error {
  status?: number
  code?: string
  currentVersion?: number
}

export interface EntityVersion {
  id: string
  version: number
}

export interface WorkoutDeleteRequest {
  id: string
  baseVersion?: number
}

export interface WorkoutDeleteAck {
  deletedWorkoutId: string
  routineVersions: EntityVersion[]
}
