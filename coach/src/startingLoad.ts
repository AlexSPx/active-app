import { z } from 'zod'
import type { CoachHistoryRepository } from '../../apps/client/lib/repositories/CoachHistoryRepository'
import { exerciseCatalog } from '../../apps/client/lib/exercises/catalog'
import type { CoachResponse } from './contracts'
import { historyExerciseFilter, historyExerciseSuggestions, normalizeHistoryName, resolveHistoryExercise } from './historyQuery'
import { readLoggedProgression } from './progressionReview'

export const startingLoadPrompt = 'Choose a starting weight'
export const confirmStartingLoad = 'Confirm lift'
export const cancelStartingLoad = 'Cancel starting weight'

export const startingLoadSchema = z.strictObject({
  version: z.literal(1),
  kind: z.literal('starting_load'),
  question: z.string().trim().min(1),
  selection: z.discriminatedUnion('kind', [
    z.strictObject({ kind: z.literal('pick_lift') }),
    z.strictObject({ kind: z.literal('confirm_lift'), catalogId: z.string().trim().min(1) }),
  ]),
})

type StartingLoad = z.infer<typeof startingLoadSchema>
type CatalogExercise = (typeof exerciseCatalog)[number]

function pickLift(question = 'Which exact exercise are you using? Type its catalog name, for example “Leg Press”, or reply with “Lift:” followed by its name.'): StartingLoad {
  return { version: 1, kind: 'starting_load', question, selection: { kind: 'pick_lift' } }
}

export async function runStartingLoad({
  message,
  previous,
  readHistory,
  now,
}: {
  message: string
  previous?: StartingLoad
  readHistory: CoachHistoryRepository['readHistory']
  now: Date
}): Promise<CoachResponse | undefined> {
  const reply = message.trim().replace(/[.!?]$/, '').toLowerCase()
  if (reply === startingLoadPrompt.toLowerCase()) return pickLift()
  if (!previous) return
  if (reply === cancelStartingLoad.toLowerCase() || reply === 'cancel') {
    return { version: 1, kind: 'answer', blocks: [{ kind: 'text', text: 'Starting-weight advice cancelled.', evidence: [] }], limitations: [] }
  }
  if (reply === confirmStartingLoad.toLowerCase()) {
    const selection = previous.selection
    if (selection.kind !== 'confirm_lift') return pickLift()
    const exercise = exerciseCatalog.find(entry => entry.id === selection.catalogId)
    if (!exercise) return pickLift()
    return advise(exercise, readHistory, now)
  }

  const named = /^lift:\s*(.*)$/i.exec(message.trim())
  const name = normalizeHistoryName(named?.[1] ?? message)
  const matches = exerciseCatalog.filter(entry => normalizeHistoryName(entry.name) === name)
  const resolved = matches.length === 0 && name ? resolveHistoryExercise(name) : undefined
  const exactExercise = matches.length === 1 ? matches[0] : resolved?.kind === 'match' ? resolved.exercise : undefined
  if (exactExercise) {
    return {
      version: 1,
      kind: 'starting_load',
      question: `Use ${exactExercise.name}? Confirm to check your recent log for this exact lift, or type a different catalog name.`,
      selection: { kind: 'confirm_lift', catalogId: exactExercise.id },
    }
  }
  const suggestions = historyExerciseSuggestions(name).slice(0, 4)
  if (!named && !matches.length && !suggestions.length) return
  return pickLift(suggestions.length
    ? `Which exact lift do you mean? Type the full catalog name. Options include ${suggestions.join(', ')}.`
    : 'Which exact lift do you mean? Reply with “Lift:” and the full catalog name, including the equipment or variation.')
}

async function advise(exercise: CatalogExercise, readHistory: CoachHistoryRepository['readHistory'], now: Date): Promise<CoachResponse> {
  const filter = historyExerciseFilter(exercise.name, exercise.id)
  const logged = await readLoggedProgression(exercise.name, async query => {
    const result = await readHistory({ ...query, exercise: filter })
    if (result.kind !== 'success') return result
    if (result.records.some(record => !record.id.trim() || record.exercises.some(entry => filter.kind !== 'catalog' || filter.match(entry) !== 'match'))) {
      return { kind: 'ambiguous', limitations: result.limitations }
    }
    return result
  }, now)
  const weight = logged?.facts.current_kg
  const reps = logged?.facts.completed_reps
  const blocks: Extract<CoachResponse, { kind: 'answer' }>['blocks'] = []
  if (logged && weight != null && reps?.every(rep => rep > 0)) {
    blocks.push({
      kind: 'text',
      text: `Recorded for ${exercise.name}: ${weight} kg for ${reps.join(', ')} reps across your last logged sets. The log gives reps and weight. How hard those sets felt is unknown.`,
      evidence: [{ kind: 'record', id: logged.loggedSets.recordId }],
    }, {
      kind: 'text',
      text: 'If those sets met your current target reps with about 3 clean reps left, and the equipment and weight basis are the same, you can check that load with a controlled trial set after warming up. If the target is higher, the setup differs, or the effort is uncertain, start lighter.',
      evidence: [],
    })
  } else {
    blocks.push({
      kind: 'text',
      text: `I found no usable recent weight for ${exercise.name}. Start with the lightest controllable setup for that lift.`,
      evidence: [],
    })
  }
  blocks.push({
    kind: 'text',
    text: 'Do 5 slow, controlled warm-up reps. If they feel easy, rest and try your planned reps. Keep the load if you finish with about 3 clean reps left. Go lighter if you cannot reach the target with that reserve or your form changes. If you have more than 3 clean reps left, you can test the smallest available increase after resting.',
    evidence: [],
  })
  return { version: 1, kind: 'answer', blocks, limitations: ['Uses local log records from the last 90 days when available.'] }
}
