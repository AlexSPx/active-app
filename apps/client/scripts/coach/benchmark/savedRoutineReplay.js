// Fixed regression outside the blind benchmark. Each fallback reproduces a plausible wrong turn.
const messages = [
  'Can you edit routines?',
  'I want to expand my PPL routine to a 4 day by adding 1 push and 1 pull days. The new push day should have a compound first exercise military press and a secondary compound bench press in the middle of the workout as a beginner of the chest muscle training.',
  'Full gym',
  "Can't you take my current routine and add just 2 mors days?",
  'I want you just to add 2 more days to it',
]

const fallbacks = [
  { action: 'reply', text: 'I can help you edit routines.' },
  { action: 'ask', field: 'equipment', text: 'What equipment do you have?' },
  { action: 'update_brief', split: 'ppl', daysPerWeek: 4, equipment: 'full_gym' },
  { action: 'reply', text: 'Consult with your trainer.' },
  {
    action: 'edit_draft',
    op: 'swap',
    day: 1,
    slot: 5,
    exerciseQuery: 'Triceps Pushdown - Rope Attachment',
  },
]

function savedPpl() {
  const updatedAt = '2026-10-12T12:00:00.000Z'
  const workouts = ['Push', 'Pull', 'Legs'].map((title, i) => ({
    id: 'existing-' + i,
    title,
    createdAt: updatedAt,
    updatedAt,
    workoutTemplate: {
      id: 'template-' + i,
      createdAt: updatedAt,
      updatedAt,
      exercises: [
        {
          exerciseId: ['bench', 'row', 'squat'][i],
          exerciseTitle: ['Bench Press', 'Barbell Row', 'Squat'][i],
          category: 'STRENGTH',
          reps: [9, 8],
          weight: [40 + i, 40 + i],
        },
      ],
    },
  }))
  const routine = {
    id: 'active-ppl',
    name: 'PPL',
    routineType: 'WEEKLY_COMPLETION',
    createdAt: updatedAt,
    updatedAt,
    pattern: workouts.map((workout, i) => ({
      dayIndex: i + 1,
      dayType: 'WORKOUT',
      workoutId: workout.id,
    })),
  }
  return { activeRoutineId: routine.id, routines: [routine], workouts }
}

module.exports = { messages, fallbacks, savedPpl }
