import type { MemorySource } from '../memory'
import { z } from 'zod'
import type { CoachResponse } from '../contracts'

export const weekdayLabels = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
] as const

/** Muscle names used by the exercise catalog. */
export const MUSCLE_GROUPS = [
  'abdominals', 'abductors', 'adductors', 'biceps', 'calves', 'chest', 'forearms', 'glutes', 'hamstrings',
  'lats', 'lower back', 'middle back', 'neck', 'quadriceps', 'shoulders', 'traps', 'triceps',
] as const
export type MuscleGroup = (typeof MUSCLE_GROUPS)[number]

export type DayFocus = 'push' | 'pull' | 'legs' | 'upper' | 'lower' | 'full_body'
export type SplitKind = 'single' | 'ppl' | 'upper_lower' | 'full_body' | 'custom'
export type SlotRole = 'main_compound' | 'secondary_compound' | 'isolation'
export type Experience = 'BEGINNER' | 'INTERMEDIATE' | 'EXPERT'
export type Range = { min: number; max: number }

/**
 * Scope numbers are 0-based session indexes. With `repeatAcrossDays: false`,
 * `scope: 'all'` constraints only apply to the first session.
 */
export type Scope = 'all' | number

export type Constraint =
  | { kind: 'muscle_count'; scope: Scope; target: 'day_primary' | 'day_secondary' | MuscleGroup; min?: number; max?: number }
  /** Integer positions are 1-based. */
  | { kind: 'slot_role'; scope: Scope; position: 'first' | 'middle' | 'last' | number; role: SlotRole; target?: MuscleGroup }
  | { kind: 'exercise_count'; scope: Scope; min?: number; max?: number }
  /** `slotIndex` is 0-based. */
  | { kind: 'scheme'; scope: Scope; slotIndex?: number; sets?: Range; reps?: Range; restSeconds?: number }
  | { kind: 'duration'; scope: Scope; maxMinutes: number }
  | { kind: 'include'; scope: Scope; query: string; catalogId?: string; position?: 'first' | 'middle' }
  | { kind: 'exclude'; tag?: string; query?: string; catalogId?: string }

export type ConstraintKind = Constraint['kind']

export type TrainingBrief = {
  split?: SplitKind
  focus?: DayFocus
  daysPerWeek?: number
  /** `day` is 0 = Monday … 6 = Sunday. */
  weekdays?: { day: number; focus?: DayFocus }[]
  constraints: Constraint[]
  repeatAcrossDays: boolean
}

export type CoachProfile = {
  equipment: 'unknown' | 'full_gym' | 'bodyweight' | string[]
  limitations: string[]
  experience?: Experience
  preferred?: string[]
}

export type Draft = Extract<CoachResponse, { kind: 'workout_draft' | 'routine_draft' }>

export type DaySlotReport = {
  catalogId: string
  role?: SlotRole
  group: 'primary' | 'secondary' | 'other'
  kept: boolean
}

export type DayReport = {
  ref: string
  title: string
  focus: DayFocus
  weekday?: number
  exerciseCount: number
  primaryCount: number
  /** Same order as the focus' secondary groups. */
  secondaryCounts: number[]
  estimatedMinutes: number
  slots: DaySlotReport[]
}

export type SolverReport = {
  ok: boolean
  days: DayReport[]
  relaxations: { rule: string; reason: string }[]
  failures: { day?: string; rule: string; detail: string; suggestion?: string }[]
  changes?: string[]
}

export type CoachState = {
  version: 2
  profile: CoachProfile
  brief: TrainingBrief
  expansion?: {
    targetId?: string
    name?: string
    active?: boolean
    total?: number
    additions?: number
    focuses?: DayFocus[]
    military?: boolean
    bench?: boolean
  }
  draft?: Draft
  report?: SolverReport
  pending?: { field: string; question: string }
}

// Flat action contract for the small on-device model: one level, primitive fields only.
const count = z.number().int().min(0).max(12)
const position = z.union([z.enum(['first', 'middle', 'last']), z.number().int().min(1).max(12)])

export const coachActionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('reply'), text: z.string().min(1) }),
  z.object({ action: z.literal('ask'), field: z.string().min(1), text: z.string().min(1) }),
  z.object({
    action: z.literal('update_brief'),
    split: z.enum(['single', 'ppl', 'upper_lower', 'full_body', 'custom']).optional(),
    focus: z.enum(['push', 'pull', 'legs', 'upper', 'lower', 'full_body']).optional(),
    /** 1-based day index when scoping count/scheme/duration to one day. */
    day: z.number().int().min(1).max(7).optional(),
    daysPerWeek: z.number().int().min(1).max(7).optional(),
    equipment: z.union([z.enum(['full_gym', 'bodyweight']), z.array(z.string().min(1))]).optional(),
    limitations: z.array(z.string().min(1)).optional(),
    repeatAcrossDays: z.boolean().optional(),
    exerciseCountMin: count.optional(),
    exerciseCountMax: count.optional(),
    primaryMuscleMin: count.optional(),
    primaryMuscleMax: count.optional(),
    secondaryMuscleMin: count.optional(),
    secondaryMuscleMax: count.optional(),
    mainCompoundPosition: position.optional(),
    secondaryCompoundPosition: position.optional(),
    sets: z.number().int().min(1).max(10).optional(),
    repsMin: z.number().int().min(1).max(100).optional(),
    repsMax: z.number().int().min(1).max(100).optional(),
    restSeconds: z.number().int().min(0).max(600).optional(),
    maxMinutes: z.number().int().min(5).max(240).optional(),
    includeExercise: z.string().min(1).optional(),
    excludeTag: z.string().min(1).optional(),
    clearConstraints: z.boolean().optional(),
  }),
  z.object({
    action: z.literal('edit_draft'),
    op: z.enum(['swap', 'add', 'remove', 'move', 'set_scheme']),
    /** 1-based workout number. */
    day: z.number().int().min(1).max(7).optional(),
    /** 1-based exercise position. */
    slot: z.number().int().min(1).max(20).optional(),
    targetSlot: z.number().int().min(1).max(20).optional(),
    exerciseQuery: z.string().min(1).optional(),
    sets: z.number().int().min(1).max(10).optional(),
    reps: z.number().int().min(1).max(100).optional(),
    restSeconds: z.number().int().min(0).max(600).optional(),
  }),
  z.object({ action: z.literal('lookup'), tool: z.enum(['history', 'catalog', 'knowledge']), query: z.string().min(1) }),
])

export type CoachAction = z.infer<typeof coachActionSchema>
export type UpdateBriefAction = Extract<CoachAction, { action: 'update_brief' }>
export type EditDraftAction = Extract<CoachAction, { action: 'edit_draft' }>
export type DraftOp = Omit<EditDraftAction, 'action'>

export function coachActionJsonSchema() {
  return z.toJSONSchema(coachActionSchema)
}

export type CoachBrainContext = {
  defaults?: MemorySource
  state: CoachState
  message: string
  history?: { role: 'user' | 'coach'; text: string }[]
  /** Tool output (lookup results, solver summaries) for the current turn. */
  observations?: string[]
}

export interface CoachBrain {
  act(context: CoachBrainContext): Promise<CoachAction | null>
  narrate(context: CoachBrainContext): Promise<string | null>
}
