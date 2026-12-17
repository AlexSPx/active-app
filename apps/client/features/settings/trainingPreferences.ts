export const goals = [
  'Build muscle',
  'Get stronger',
  'Improve endurance',
  'Stay consistent',
  'Track my workouts',
] as const
export const experienceLevels = ['Beginner', 'Intermediate', 'Advanced'] as const
export const places = ['Gym', 'Home', 'Outdoors', 'It varies'] as const
export const equipment = [
  'Dumbbells',
  'Barbells',
  'Machines',
  'Cables',
  'Kettlebells',
  'Bands',
  'Bodyweight',
] as const
export const weekdays = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
] as const
export const durations = ['15 min', '30 min', '45 min', '60 min', '90+ min'] as const

export interface TrainingPreferences {
  goals: (typeof goals)[number][]
  experience: (typeof experienceLevels)[number] | null
  place: (typeof places)[number] | null
  equipment: (typeof equipment)[number][]
  days: (typeof weekdays)[number][]
  duration: (typeof durations)[number] | null
}

export function emptyTrainingPreferences(): TrainingPreferences {
  return { goals: [], experience: null, place: null, equipment: [], days: [], duration: null }
}

function formatList(items: string[]) {
  if (items.length <= 1) return items[0] ?? ''
  if (items.length === 2) return `${items[0]} and ${items[1]}`
  return `${items.slice(0, -1).join(', ')}, and ${items[items.length - 1]}`
}

export function suggestedWorkout(preferences: TrainingPreferences) {
  const { goals, experience, place, equipment, duration } = preferences
  const length = duration ? duration.replace(' min', '-minute') + ' ' : ''
  const level = experience ? experience.toLowerCase() + ' ' : ''
  const location =
    place === 'Gym'
      ? ' at the gym'
      : place === 'Home'
        ? ' at home'
        : place === 'Outdoors'
          ? ' outdoors'
          : ''
  const onlyBodyweight = equipment.length === 1 && equipment[0] === 'Bodyweight'
  const gear =
    equipment.length && !onlyBodyweight
      ? ' using ' +
        formatList(
          equipment.map((item) => (item === 'Bodyweight' ? 'bodyweight exercises' : item.toLowerCase()))
        )
      : ''
  const goal = goals[0] && goals[0] !== 'Track my workouts' ? ' to ' + goals[0].toLowerCase() : ''
  const style = onlyBodyweight
    ? 'bodyweight '
    : !equipment.length && place === 'It varies'
      ? 'flexible '
      : !length && !level && !location && !gear && !goal
        ? 'full-body '
        : ''
  return `Build me ${!length && experience && experience !== 'Beginner' ? 'an' : 'a'} ${length}${level}${style}workout${location}${gear}${goal}`
}
