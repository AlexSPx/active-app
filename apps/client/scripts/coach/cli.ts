/// <reference types="node" />

import { readFile } from 'node:fs/promises'
import { parseArgs } from 'node:util'
import { z } from 'zod'
import {
  applyWorkoutFollowUp,
  coachConversationContext,
  runConstrainedCoachTurn,
} from '../../features/coach/constrainedTurn'
import { exactTechniqueExercise } from '../../features/coach/techniqueAdvice'
import { coachInstructions } from '../../features/coach/prompts'
import { activeCoachModel, progressionExtractionModel } from '../../features/coach/runtime/modelManifest'
import type { CoachGenerationResult, CoachProgressionExtractor } from '../../features/coach/runtime/types'
import {
  boundedCoachSession,
  coachMaxOutputTokens,
  coachTurnTimeoutMs,
} from '../../features/coach/session'
import {
  CoachHistoryRepository,
  coachHistoryExercisesSchema,
} from '../../lib/repositories/CoachHistoryRepository'
import { routinesArraySchema, workoutsArraySchema } from '../../lib/schemas/api'
import { createLlamaServerSession } from './llamaServer'

const usage = `Usage: npx tsx@4.23.16 scripts/coach/cli.ts [--port PORT] [--intent-port PORT] [--seed SEED] [--fixtures FILE] [--workout-selection model|deterministic] PROMPT [FOLLOW_UP ...]
       npx tsx@4.23.16 scripts/coach/cli.ts --model-info

Send each prompt through the app's Coach turn using a local llama-server on
127.0.0.1 (default port 18081). Prints one JSON line per turn. Prompts passed
together form a conversation. The default model seed is 42.

Starting weight: pass 'Choose a starting weight' 'Leg Press' 'Confirm lift' as three prompts.

--intent-port PORT  Route intent classification to a second local llama-server.
--merge-user-turns  Join consecutive user messages for strict alternating chat templates.
--catalog-technique  Enable catalog-checked technique cues for named exercises (default: on).
--no-catalog-technique  Disable catalog-checked technique cues.
--technique-exercise EXERCISE  Select an exact catalog ID or unique display name in catalog-technique mode.
--progression-review  Run progression review only. Use --port for the extraction adapter server.
--fixtures FILE  JSON file with optional history, workouts, routines and activeRoutineId.
--workout-selection  Choose model or deterministic exercise selection (default: model).
--model-info     Print the pinned artifact metadata and settings as JSON.
--help           Show this usage.`

const timestamp = z.iso.datetime({ offset: true })
const fixtureSchema = z.strictObject({
  history: z
    .array(
      z.strictObject({
        id: z.string().trim().min(1).max(200),
        createdAt: timestamp,
        startTime: timestamp.optional(),
        exerciseRecords: coachHistoryExercisesSchema,
      })
    )
    .default([]),
  workouts: workoutsArraySchema.default([]),
  routines: routinesArraySchema.default([]),
  activeRoutineId: z.string().nullable().default(null),
})

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      port: { type: 'string', default: '18081' },
      'intent-port': { type: 'string' },
      'catalog-technique': { type: 'boolean', default: true },
      'no-catalog-technique': { type: 'boolean' },
      'technique-exercise': { type: 'string', multiple: true },
      'progression-review': { type: 'boolean' },
      'merge-user-turns': { type: 'boolean' },
      seed: { type: 'string', default: '42' },
      fixtures: { type: 'string' },
      'workout-selection': { type: 'string', default: 'model' },
      'model-info': { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
    },
  })
  if (values.help) {
    console.log(usage)
    return
  }
  const catalogTechniqueEnabled = values['catalog-technique'] && !values['no-catalog-technique']
  const exerciseChoices = values['technique-exercise']
  if (exerciseChoices && (!catalogTechniqueEnabled || values['progression-review'] || values['model-info'])) {
    throw new Error('Use --technique-exercise with --catalog-technique in a Coach conversation.')
  }
  if (exerciseChoices && exerciseChoices.length !== 1) {
    throw new Error('Which one exercise should Coach use? Pass one --technique-exercise value.')
  }
  const techniqueExercise = exerciseChoices ? exactTechniqueExercise(exerciseChoices[0]) : undefined
  if (values['model-info']) {
    console.log(JSON.stringify(values['progression-review'] ? progressionExtractionModel : activeCoachModel))
    return
  }

  const prompts = z
    .array(z.string().trim().min(1))
    .min(1, 'Provide a quoted prompt.')
    .parse(positionals)
  const port = z.coerce.number().int().min(1).max(65535).parse(values.port)
  const intentPort = z.coerce
    .number()
    .int()
    .min(1)
    .max(65535)
    .optional()
    .parse(values['intent-port'])
  const seed = z.coerce.number().int().min(0).max(4294967294).parse(values.seed)
  const workoutSelection = z.enum(['model', 'deterministic']).parse(values['workout-selection'])
  const rawFixtures: unknown =
    values.fixtures === undefined ? {} : JSON.parse(await readFile(values.fixtures, 'utf8'))
  const { history, ...library } = fixtureSchema.parse(rawFixtures)
  const rows = history.map((record) => ({
    id: record.id,
    created_at: record.createdAt,
    start_time: record.startTime ?? null,
    exercise_records: JSON.stringify(record.exerciseRecords),
  }))
  const repository = new CoachHistoryRepository({ getAllAsync: async () => rows })

  const runtime = createLlamaServerSession({
    port,
    intentPort,
    mergeAdjacentUserTurns: values['merge-user-turns'],
    seed,
    settings: activeCoachModel.settings,
  })
  const { session } = boundedCoachSession(runtime)
  const items: Parameters<typeof coachConversationContext>[0] = []
  let sessionSyncedCount = 0
  try {
    await session.appendSystemMessage(coachInstructions)
    for (const prompt of prompts) {
      const generations: CoachGenerationResult[] = []
      const request = applyWorkoutFollowUp(prompt, items)
      const last = items.at(-1)
      const previous = last?.kind === 'response' && last.response.kind === 'progression_review' ? last.response : undefined
      let usedGeneralSession = false
      const extract: CoachProgressionExtractor = async (prompt, input) => {
        const isProgression = values['progression-review']
        const settings = isProgression ? progressionExtractionModel.settings : activeCoachModel.settings
        const extraction = createLlamaServerSession({ port, seed, settings })
        try {
          await extraction.appendSystemMessage(coachInstructions)
          await extraction.appendUserMessage(prompt)
          const generation = await extraction.generate(input)
          generations.push(generation)
          return generation
        } finally {
          await extraction.dispose()
        }
      }
      const start = performance.now()
      const result = await runConstrainedCoachTurn({
        catalogTechnique: techniqueExercise ?? catalogTechniqueEnabled,
        previousStartingLoad: last?.kind === 'response' && last.response.kind === 'starting_load' ? last.response : undefined,
        progression: values['progression-review'] ? { previous, extract, only: true } : undefined,
        message: request,
        libraryMessage: prompt,
        workoutSelection,
        priorUserMessages: items.flatMap((item) => (item.kind === 'user' ? [item.text] : [])),
        session: async () => {
          if (items.length > sessionSyncedCount) {
            await session.appendUserMessage(coachConversationContext(items.slice(sessionSyncedCount)))
            sessionSyncedCount = items.length
          }
          return {
            ...session,
            async generate(input) {
              usedGeneralSession = true
              const generation = await session.generate(input)
              generations.push(generation)
              return generation
            },
          }
        },
        signal: AbortSignal.timeout(coachTurnTimeoutMs),
        isCurrentProfile: () => true,
        maxOutputTokens: coachMaxOutputTokens,
        readHistory: (query) => repository.readHistory(query),
        readLibrary: async () => library,
      })
      console.log(JSON.stringify({ prompt, request, result, generations, elapsedMs: Math.round(performance.now() - start) }))
      if (
        result.kind === 'failure' ||
        generations.some(
          (generation) => generation.kind === 'failure' && generation.code === 'runtime_error'
        )
      ) {
        process.exitCode = 1
      }
      if (result.kind === 'failure') break
      items.push(
        { kind: 'user', text: prompt },
        { kind: 'response', response: result.response, request }
      )
      if (usedGeneralSession) sessionSyncedCount = items.length
    }
  } finally {
    await session.dispose()
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error))
  process.exitCode = 2
})
