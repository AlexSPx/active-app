import { weekdays, type TrainingPreferences } from '../../apps/client/features/settings/trainingPreferences'
import type { CoachState, Constraint } from './v2/types'

export const movementLimits = ['Knee', 'Lower back', 'Shoulder', 'Wrist', 'High impact'] as const
export const extraEquipment = ['Bench', 'Squat rack', 'Weight plates', 'Pull-up bar'] as const

export interface CoachMemory {
  enabled: boolean
  limitations: (typeof movementLimits)[number][]
  equipment: (typeof extraEquipment)[number][]
  preferred: string[]
  avoided: string[]
}

export function emptyCoachMemory(): CoachMemory {
  return { enabled: true, limitations: [], equipment: [], preferred: [], avoided: [] }
}

export interface MemorySource {
  trainingPreferences: TrainingPreferences
  coachMemory: CoachMemory
}

// Overlay defaults for inference and planning only. Conversation snapshots retain explicit choices.
export function withCoachMemory(state: CoachState, source?: MemorySource): CoachState {
  if (!source?.coachMemory.enabled) return state
  const { trainingPreferences: training, coachMemory: memory } = source
  const profile = { ...state.profile }
  const brief = { ...state.brief, constraints: [...state.brief.constraints] }
  const gear = [...training.equipment, ...memory.equipment]
  if (profile.equipment === 'unknown') {
    if (gear.length)
      profile.equipment = gear.length === 1 && gear[0] === 'Bodyweight' ? 'bodyweight' : gear
    else if (training.place === 'Gym') profile.equipment = 'full_gym'
  }
  if (!profile.experience && training.experience) {
    profile.experience = (
      { Beginner: 'BEGINNER', Intermediate: 'INTERMEDIATE', Advanced: 'EXPERT' } as const
    )[training.experience]
  }
  profile.limitations = [...new Set([...profile.limitations, ...memory.limitations])]
  if (memory.preferred.length) profile.preferred = memory.preferred
  for (const catalogId of memory.avoided) brief.constraints.push({ kind: 'exclude', catalogId })
  if (
    training.duration &&
    training.duration !== '90+ min' &&
    !brief.constraints.some((c) => c.kind === 'duration' && c.scope === 'all')
  ) {
    const duration: Constraint = {
      kind: 'duration',
      scope: 'all',
      maxMinutes: parseInt(training.duration, 10),
    }
    brief.constraints.unshift(duration)
  }
  if (
    training.days.length &&
    !brief.weekdays &&
    brief.split &&
    brief.split !== 'single' &&
    brief.split !== 'custom' &&
    (!brief.daysPerWeek || brief.daysPerWeek === training.days.length)
  ) {
    brief.weekdays = training.days.map((day) => ({ day: weekdays.indexOf(day) }))
  }
  return { ...state, profile, brief }
}
