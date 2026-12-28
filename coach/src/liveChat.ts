import { exerciseCatalogById } from '../../apps/client/lib/data/exercises'
import type { LoadUnit } from '../../apps/client/utils/load'
import type { RunningWorkoutExercise as Exercise } from '../../apps/client/features/workout-session/stores/runningWorkoutStore'
import { nextSetAdvice, shortenWorkout, swapChoices, type LiveSuggestion } from './liveWorkout'
import type { LiveRoute } from './liveIntent'
import type { MemorySource } from './memory'

export type LiveChange = { label: string; updated: Exercise[] }
export type LiveReply = { text: string; changes?: LiveChange[] }

function suggestionReply(suggestion: LiveSuggestion, name?: string): LiveReply {
  const { title, detail, updated } = suggestion
  return {
    text: [name, title, detail].filter(Boolean).join('\n'),
    changes: updated ? [{ label: 'Apply to this workout only', updated }] : undefined,
  }
}

export function liveReply(
  route: LiveRoute,
  exercises: Exercise[],
  unit: LoadUnit,
  memory: MemorySource
): LiveReply | undefined {
  const { intent, exercise: position } = route
  if (intent === 'other') return
  if (intent === 'clarify')
    return { text: 'How did that set feel? How many more clean reps could you have done?' }
  if (intent === 'pain')
    return {
      text: 'Stop the exercise and rest. Don’t push through pain or dizziness. Seek medical care if symptoms persist or worsen.',
    }
  if (intent === 'shorten') return suggestionReply(shortenWorkout(exercises))
  const remaining = (item: Exercise) => item.sessionSets.filter((s) => !s.completed).length
  const unfinished = exercises.filter((item) => remaining(item) > 0)
  const started = unfinished.filter((item) => item.sessionSets.some((s) => s.completed))
  const named = exercises[position - 1]
  if (position && !named)
    return { text: 'Which exercise in this workout do you mean? Include its name in your request.' }
  if (intent === 'progress') {
    const list = named ? [named] : exercises
    const left = list.reduce((n, item) => n + remaining(item), 0)
    const total = list.reduce((n, item) => n + item.sessionSets.length, 0)
    return {
      text: [
        `${total - left} of ${total} sets complete. ${left} remaining.`,
        ...list
          .filter((item) => remaining(item))
          .map((item) => `${item.name} · ${remaining(item)} left`),
      ].join('\n'),
    }
  }
  const feedback = intent === 'easy' || intent === 'missed' || intent === 'hold'
  if (feedback && !named && !started.length)
    return { text: 'Check off a set on an exercise with another set remaining, then ask again.' }
  if (!named && started.length > 1)
    return {
      text: 'Which exercise do you mean? Include the exercise name in your request so I can check the right set.',
    }
  const item = named ?? started[0] ?? unfinished[0]
  if (!item) return { text: 'All sets are complete. Finish the workout to review your session.' }
  if (feedback) {
    if (!started.includes(item))
      return {
        text: `${item.name} needs a checked set and another set remaining before I can suggest a change.`,
      }
    if (item.category === 'CARDIO' || item.coachPrescription?.sets[0]?.kind === 'timed')
      return { text: 'I can only adjust reps for strength sets.' }
    const reserve = route.reserve
    const estimate = reserve
      ? `You had ${reserve.atLeast ? 'at least ' : ''}${reserve.reps} ${reserve.reps === 1 ? 'rep' : 'reps'} in reserve.`
      : ''
    if (intent === 'hold')
      return {
        text: `${item.name}\n${estimate} Rest fully before the next set. Keep the same target if you can maintain good form, or go lighter if needed.`,
      }
    const suggestion = nextSetAdvice(exercises, item, intent, unit, reserve?.reps)
    return suggestionReply(suggestion, [item.name, estimate].filter(Boolean).join('\n'))
  }
  if (intent === 'technique') {
    const steps = exerciseCatalogById.get(item.id)?.instructions ?? item.instructions
    return {
      text: steps?.length
        ? [item.name, ...steps.map((step, i) => `${i + 1}. ${step}`)].join('\n')
        : `I don’t have technique instructions for ${item.name}.`,
    }
  }
  const choices = swapChoices(exercises, item, memory)
  if (!choices.length)
    return {
      text: `I couldn’t find a swap for ${item.name}. I can only replace an unstarted, standalone strength exercise with a compatible alternative.`,
    }
  return {
    text: `For ${item.name}, you could use ${choices.map((c) => c.replacement.name).join(' or ')}. Pick one to replace it for this session only. The set count stays the same. Choose new reps and weight after warming up.`,
    changes: choices.map((c) => ({ label: c.title, updated: c.updated })),
  }
}
