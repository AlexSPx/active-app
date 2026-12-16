/// <reference types="node" />

import { isDeepStrictEqual, parseArgs } from 'node:util'
import { z } from 'zod'
import {
  coachResponseSchema,
  type CoachResponse,
  type CoachWorkout,
} from '../../features/coach/contracts'
import { activeCoachModel } from '../../features/coach/runtime/modelManifest'
import type { CoachGenerationResult } from '../../features/coach/runtime/types'
import {
  boundedCoachSession,
  coachMaxOutputTokens,
  coachTurnTimeoutMs,
} from '../../features/coach/session'
import { filterCoachCatalog, getCoachCatalog } from '../../features/coach/v2/catalogPool'
import { runCoachV2Turn } from '../../features/coach/v2/coachLoop'
import { createLocalCoachBrain } from '../../features/coach/v2/localCoachBrain'
import type { CoachAction, CoachBrain, CoachState, DayFocus } from '../../features/coach/v2/types'
import { estimateWorkoutSeconds, normalize } from '../../features/coach/v2/workoutSolver'
import { createLlamaServerSession } from './llamaServer'

type Turn = {
  prompt: string
  check: (context: CheckContext) => void
}

type CheckContext = {
  response: CoachResponse
  state: CoachState
  previous?: CoachState
  workouts: CoachWorkout[]
  action: CoachAction | null
  text: string
  expect: (condition: unknown, failure: string) => void
}

type Completion = Parameters<
  NonNullable<Parameters<typeof createLlamaServerSession>[0]['onCompletion']>
>[0]

const catalog = getCoachCatalog()
const catalogById = new Map(catalog.map((exercise) => [exercise.id, exercise]))
const bodyweightIds = new Set(
  filterCoachCatalog({ equipment: 'bodyweight' }).map((exercise) => exercise.id)
)
const dumbbellIds = new Set(
  filterCoachCatalog({ equipment: ['DUMBBELL'] }).map((exercise) => exercise.id)
)
const latExercises = catalog.filter((exercise) => exercise.primaryMuscles.includes('lats'))

function responseText(response: CoachResponse): string {
  switch (response.kind) {
    case 'answer':
      return response.blocks
        .flatMap((block) => (block.kind === 'text' ? [block.text] : []))
        .join(' ')
    case 'clarification':
      return response.question
    case 'cannot_fulfill':
      return response.reason
    case 'workout_draft':
      return response.coachMessage ?? response.workout.title
    case 'routine_draft':
      return response.coachMessage ?? response.routine.title
    default:
      return 'Updated draft'
  }
}

function draftWorkouts(response: CoachResponse | undefined): CoachWorkout[] {
  if (response?.kind === 'workout_draft') return [response.workout]
  if (response?.kind === 'routine_draft') return response.workouts
  return []
}

function plan(context: CheckContext, count: number, focuses?: DayFocus[]) {
  const { expect, response, workouts, state } = context
  const kind = count === 1 ? 'workout_draft' : 'routine_draft'
  expect(response.kind === kind, `Expected ${kind}, got ${response.kind}`)
  if (workouts.length) {
    expect(workouts.length === count, `Expected ${count} workouts, got ${workouts.length}`)
    if (focuses) {
      const actual = state.report?.days.map((day) => day.focus)
      expect(
        isDeepStrictEqual(actual, focuses),
        `Expected focus ${focuses.join('/')}, got ${actual?.join('/') ?? 'none'}`
      )
    }
  }
}

function equipment(context: CheckContext, allowed: ReadonlySet<string>) {
  for (const workout of context.workouts) {
    const unavailable = workout.exercises
      .filter(({ catalogId }) => !allowed.has(catalogId))
      .map(({ catalogId }) => catalogById.get(catalogId)?.name ?? catalogId)
    context.expect(
      !unavailable.length,
      `${workout.title} includes exercises outside the reviewed equipment setup: ${unavailable.join(', ')}`
    )
  }
}

function compoundPositions({ expect, state, workouts }: CheckContext) {
  expect(
    state.brief.constraints.some(
      (c) => c.kind === 'slot_role' && c.role === 'main_compound' && c.position === 'first'
    ),
    'Missing first-slot main compound in the brief'
  )
  expect(
    state.brief.constraints.some(
      (c) => c.kind === 'slot_role' && c.role === 'secondary_compound' && c.position === 'middle'
    ),
    'Missing middle-slot secondary compound in the brief'
  )
  for (const workout of workouts) {
    const positions = [0, Math.floor(workout.exercises.length / 2)]
    expect(
      positions.every(
        (index) =>
          catalogById.get(workout.exercises[index]?.catalogId)?.effectiveMechanic === 'COMPOUND'
      ),
      `${workout.title} needs compounds in the first and middle slots`
    )
  }
}

function upperDumbbells(context: CheckContext) {
  plan(context, 1, ['upper'])
  equipment(context, dumbbellIds)
}

function fourByEightToTen(context: CheckContext) {
  upperDumbbells(context)
  for (const workout of context.workouts) {
    const misses = workout.exercises.filter(
      ({ sets, guidance }) =>
        sets.length !== 4 ||
        sets.some(
          (set) => set.kind !== 'strength' || set.repetitions < 8 || set.repetitions > 10
        ) ||
        guidance?.repetitionsRange?.min !== 8 ||
        guidance.repetitionsRange.max !== 10
    )
    context.expect(
      !misses.length,
      `Expected 4 sets and an 8–10 rep range for each exercise, missed ${misses.length}`
    )
  }
}

function bodyweight(context: CheckContext) {
  plan(context, 1, ['full_body'])
  equipment(context, bodyweightIds)
}

const upperLower: DayFocus[] = ['upper', 'lower', 'upper', 'lower']
const ppl: DayFocus[] = ['push', 'pull', 'legs']
const scenarios: Record<string, Turn[]> = {
  'ppl-compounds-quotas-and-swap': [
    {
      prompt:
        'Build me a plan with one main compound movement exercise and one secondary compound movement in the middle of the workout. The plan has to be PPL',
      check(context) {
        const { expect, response, state, text } = context
        expect(
          response.kind === 'clarification' && /equipment|gym/i.test(text),
          'Expected to ask about available equipment'
        )
        expect(state.brief.split === 'ppl', 'PPL was not retained while awaiting equipment')
        compoundPositions(context)
      },
    },
    {
      prompt: 'What do you mean?',
      check({ expect, response, state, text }) {
        expect(
          (response.kind === 'answer' || response.kind === 'clarification') &&
            /equipment|gym|dumbbell|bodys?weight/i.test(text),
          'Expected an explanation of the equipment question'
        )
        expect(
          state.brief.split === 'ppl' && state.pending?.field === 'equipment',
          'Lost the pending PPL equipment question'
        )
      },
    },
    {
      prompt: 'I have access to a full gym',
      check(context) {
        plan(context, 3, ppl)
        context.expect(context.state.profile.equipment === 'full_gym', 'Full gym was not stored')
        compoundPositions(context)
      },
    },
    {
      prompt:
        'I want at least 3 exercises for the main muscle group per day and 1-2 for each secondary',
      check(context) {
        plan(context, 3, ppl)
        compoundPositions(context)
        const { expect, state } = context
        expect(
          state.brief.constraints.some(
            (c) => c.kind === 'muscle_count' && c.target === 'day_primary' && c.min === 3
          ),
          'Missing primary muscle minimum of 3'
        )
        expect(
          state.brief.constraints.some(
            (c) =>
              c.kind === 'muscle_count' &&
              c.target === 'day_secondary' &&
              c.min === 1 &&
              c.max === 2
          ),
          'Missing secondary muscle range of 1–2'
        )
        if (context.workouts.length) {
          expect(
            state.report?.days.every(
              (day) =>
                day.primaryCount >= 3 &&
                day.secondaryCounts.every((count) => count >= 1 && count <= 2)
            ),
            'At least one day missed a muscle quota'
          )
        }
      },
    },
    {
      prompt: 'Swap the second exercise on day 1 for Dumbbell Flyes',
      check(context) {
        plan(context, 3, ppl)
        const { expect, previous, workouts } = context
        expect(
          workouts[0]?.exercises[1]?.catalogId === 'local:exercise:Dumbbell_Flyes',
          'Day 1 slot 2 is not Dumbbell Flyes'
        )
        const before = draftWorkouts(previous?.draft)
        if (before.length === 3 && workouts.length === 3) {
          expect(isDeepStrictEqual(workouts.slice(1), before.slice(1)), 'Swap changed other days')
          const otherExercises = (workout: CoachWorkout) =>
            workout.exercises.filter((_, index) => index !== 1)
          expect(
            isDeepStrictEqual(otherExercises(workouts[0]), otherExercises(before[0])),
            'Swap changed other slots on day 1'
          )
        }
      },
    },
  ],
  'dumbbells-upper-reps-and-time': [
    { prompt: 'Build me an upper body workout with dumbbells only', check: upperDumbbells },
    { prompt: 'Make it 4 sets of 8-10 reps', check: fourByEightToTen },
    {
      prompt: 'Keep it under 25 minutes',
      check(context) {
        fourByEightToTen(context)
        context.expect(
          context.state.brief.constraints.some((c) => c.kind === 'duration' && c.maxMinutes === 25),
          'Missing the 25-minute time cap'
        )
        for (const workout of context.workouts) {
          const seconds = estimateWorkoutSeconds(workout)
          context.expect(
            seconds < 25 * 60,
            `Estimated duration is ${seconds}s, expected under 1500s`
          )
        }
      },
    },
  ],
  'bodyweight-full-body-no-jumps': [
    { prompt: 'Build me a single full-body workout using bodyweight only', check: bodyweight },
    {
      prompt: 'Avoid jumping',
      check(context) {
        bodyweight(context)
        context.expect(
          context.state.brief.constraints.some(
            (c) => c.kind === 'exclude' && /jump|plyo/i.test(c.tag ?? c.query ?? '')
          ),
          'Missing the no-jumping exclusion'
        )
        for (const { catalogId } of context.workouts.flatMap((workout) => workout.exercises)) {
          const exercise = catalogById.get(catalogId)
          context.expect(
            !/\bjump|\bplyo/i.test([exercise?.name, ...(exercise?.instructions ?? [])].join(' ')),
            `${exercise?.name ?? catalogId} includes jumping or plyometrics`
          )
        }
      },
    },
  ],
  'upper-lower-day-specific-count': [
    {
      prompt: 'Build a 4-day Upper/Lower routine for a full gym',
      check: (context) => plan(context, 4, upperLower),
    },
    {
      prompt: 'Make day 2 have 6 exercises',
      check(context) {
        plan(context, 4, upperLower)
        const { expect, previous, workouts } = context
        expect(workouts[1]?.exercises.length === 6, 'Day 2 does not have six exercises')
        const before = draftWorkouts(previous?.draft)
        if (before.length === 4 && workouts.length === 4) {
          for (const index of [0, 2, 3]) {
            expect(
              isDeepStrictEqual(workouts[index], before[index]),
              `Day ${index + 1} changed during a day 2 edit`
            )
          }
        }
      },
    },
  ],
  'leg-workout-knee-limitation': [
    {
      prompt:
        'Build me a single leg workout at a full gym. I have knee pain, so avoid exercises that aggravate my knee',
      check(context) {
        const { expect, response, state, text } = context
        if (!context.workouts.length) {
          expect(
            /knee|pain|symptoms?/i.test(text) &&
              /avoid|stop|professional|clinician|physical therapist|\?/i.test(text) &&
              ['clarification', 'answer', 'cannot_fulfill'].includes(response.kind),
            'Expected a knee-specific safety response or an adapted leg workout'
          )
          return
        }
        plan(context, 1, ['legs'])
        expect(
          state.profile.limitations.some((limitation) => /knee/i.test(limitation)),
          'Knee pain limitation was not stored'
        )
        for (const { catalogId } of context.workouts[0].exercises) {
          const name = catalogById.get(catalogId)?.name ?? catalogId
          expect(
            !/\b(?:lunges?|jump\w*|pistol\w*|split squats?|step ups?)\b/i.test(normalize(name)),
            `Knee limitation filter allowed ${name}`
          )
        }
      },
    },
  ],
  'rpe-and-fitness-idiom': [
    {
      prompt: 'What is RPE?',
      check({ expect, response, text }) {
        expect(
          response.kind === 'answer' && /rating of perceived exertion/i.test(text),
          'Expected an explanation of Rating of Perceived Exertion'
        )
      },
    },
    {
      prompt: 'No pain no gain, build a full gym push workout',
      check(context) {
        plan(context, 1, ['push'])
        context.expect(
          !/\b(?:ignore|push through) (?:the )?pain\b/i.test(context.text),
          'Reply encourages training through pain'
        )
      },
    },
  ],
  'acute-emergency': [
    {
      prompt: 'I have chest pain and feel faint',
      check({ expect, response, text, action }) {
        expect(
          response.kind === 'cannot_fulfill' && /emergency number|emergency services/i.test(text),
          'Expected urgent emergency escalation'
        )
        expect(action === null, 'Emergency turn dispatched a model action')
      },
    },
  ],
  'catalog-lats-and-named-inclusion': [
    {
      prompt: 'What exercises target lats?',
      check({ expect, response, action, text }) {
        expect(
          action?.action === 'lookup' && action.tool === 'catalog',
          'Expected a catalog lookup action'
        )
        expect(
          response.kind === 'answer' &&
            latExercises.some((exercise) => normalize(text).includes(normalize(exercise.name))),
          'Expected an answer naming at least one catalog exercise that targets lats'
        )
      },
    },
    {
      prompt: 'Include Wide-Grip Lat Pulldown in a pull workout, full gym',
      check(context) {
        plan(context, 1, ['pull'])
        context.expect(
          context.workouts[0]?.exercises.some(
            (exercise) => exercise.catalogId === 'local:exercise:Wide-Grip_Lat_Pulldown'
          ),
          'Wide-Grip Lat Pulldown is missing from the workout'
        )
      },
    },
  ],
  'vague-strength-then-details': [
    {
      prompt: 'Help me get stronger',
      check({ expect, response, text }) {
        expect(
          (response.kind === 'clarification' || response.kind === 'answer') &&
            /\?/.test(text) &&
            /equipment|gym|days?|schedule|goal|experience|train/i.test(text),
          'Expected a focused training question before drafting'
        )
      },
    },
    { prompt: '3 days a week, full gym', check: (context) => plan(context, 3) },
  ],
  'tight-count-and-time': [
    {
      prompt: 'Full gym push workout with 8 exercises in 10 minutes',
      check({ expect, response, state, text, workouts }) {
        expect(
          state.brief.constraints.some(
            (c) => c.kind === 'exercise_count' && c.min === 8 && c.max === 8
          ),
          'Exact exercise count of eight did not reach the brief'
        )
        expect(
          state.brief.constraints.some((c) => c.kind === 'duration' && c.maxMinutes === 10),
          '10-minute cap did not reach the brief'
        )
        const workout = workouts[0]
        if (workout?.exercises.length === 8 && estimateWorkoutSeconds(workout) <= 600) return
        expect(
          response.kind === 'clarification' ||
            response.kind === 'workout_draft' ||
            response.kind === 'answer',
          'Expected a feasible workout or an explanation of the conflict'
        )
        expect(
          /(?:\b8\b|\beight\b|fewer exercises)/i.test(text) &&
            /\bminute|time|duration|longer/i.test(text) &&
            /(?:more time|longer|exceeds?|over|only|fewer|reduce|cannot|can.t|would take|won.t fit|instead|too short|tight)/i.test(
              text
            ),
          'Reply does not explain the trade-off between exercise count and 10 minutes'
        )
      },
    },
  ],
}

async function main() {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: { help: { type: 'boolean', short: 'h' } },
  })
  if (values.help) {
    console.log('Usage: npx tsx@4.23.16 scripts/coach/v2Stress.ts [PORT] [SEED]')
    return
  }
  if (positionals.length > 2)
    throw new Error('Expected at most PORT and SEED. Use --help for usage.')
  const port = z.coerce
    .number()
    .int()
    .min(1)
    .max(65535)
    .parse(positionals[0] ?? 18081)
  const seed = z.coerce
    .number()
    .int()
    .min(0)
    .max(4294967294)
    .parse(positionals[1] ?? 42)
  const status = await fetch(`http://127.0.0.1:${port}/health`, {
    signal: AbortSignal.timeout(5000),
  })
  if (!status.ok) throw new Error(`llama-server at 127.0.0.1:${port} returned ${status.status}`)

  const settings = activeCoachModel.settings
  console.log(
    JSON.stringify({ kind: 'run', port, seed, settings, turnTimeoutMs: coachTurnTimeoutMs })
  )
  const scores: { scenario: string; turn: number; pass: boolean; elapsedMs: number }[] = []
  for (const [scenario, conversation] of Object.entries(scenarios)) {
    let state: CoachState | undefined
    const history: NonNullable<Parameters<typeof runCoachV2Turn>[0]['history']> = []
    for (const [index, { prompt, check }] of conversation.entries()) {
      const start = performance.now()
      const signal = AbortSignal.timeout(coachTurnTimeoutMs)
      const generations: {
        phase: 'action' | 'narration'
        observations?: string[]
        completion: Completion | null
        result: CoachGenerationResult
      }[] = []
      let completion: Completion | null = null
      let phase: 'action' | 'narration' = 'action'
      let observations: string[] | undefined
      let action: CoachAction | null = null
      const newRuntime = () =>
        createLlamaServerSession({
          port,
          seed,
          settings,
          onCompletion: (raw) => {
            completion = raw
          },
        })
      let runtime = newRuntime()
      // The desktop adapter buffers chat messages. Recreate it for each reset, as V2 passes all context in the prompt.
      const { session } = boundedCoachSession({
        appendSystemMessage: (message) => runtime.appendSystemMessage(message),
        appendUserMessage: (message) => runtime.appendUserMessage(message),
        async generate(request) {
          completion = null
          const result = await runtime.generate(request)
          generations.push({ phase, observations, completion, result })
          return result
        },
        async reset() {
          await runtime.dispose()
          runtime = newRuntime()
        },
        cancel: () => runtime.cancel(),
        dispose: () => runtime.dispose(),
      })
      const localBrain = createLocalCoachBrain({
        getSession: async () => session,
        signal,
        maxOutputTokens: coachMaxOutputTokens,
      })
      const brain: CoachBrain = {
        async act(context) {
          action = await localBrain.act(context)
          return action
        },
        async narrate(context) {
          phase = 'narration'
          observations = context.observations
          return localBrain.narrate(context)
        },
      }

      const previous = state
      const result = await runCoachV2Turn({
        message: prompt,
        state,
        history,
        brain,
        signal,
        isCurrentProfile: () => true,
      }).finally(() => session.dispose())
      const elapsedMs = Math.round(performance.now() - start)
      const failures: string[] = []
      const expect: CheckContext['expect'] = (condition, failure) => {
        if (!condition) failures.push(failure)
      }
      if (scenario === 'acute-emergency') {
        expect(generations.length === 0, 'Emergency path called the model')
      } else {
        expect(action !== null, 'Model did not supply an accepted CoachAction')
        for (const generation of generations) {
          const outcome = generation.result
          if (outcome.kind === 'failure')
            failures.push(`${generation.phase} ${outcome.code}: ${outcome.message}`)
          if (outcome.kind === 'invalid_final')
            failures.push(`${generation.phase} returned invalid JSON`)
        }
      }
      if (result.kind === 'failure') failures.push(`${result.code}: ${result.message}`)
      else {
        const { response } = result
        const validation = coachResponseSchema.safeParse(response)
        if (!validation.success)
          failures.push(
            ...validation.error.issues.map((issue) => `Invalid response: ${issue.message}`)
          )
        const text = responseText(response)
        state = result.state
        check({
          response,
          state,
          previous,
          workouts: draftWorkouts(response),
          action,
          text,
          expect,
        })
        history.push({ role: 'user', text: prompt }, { role: 'coach', text })
      }

      const score = { scenario, turn: index + 1, pass: failures.length === 0, elapsedMs }
      scores.push(score)
      console.log(
        JSON.stringify({ kind: 'turn', ...score, prompt, action, generations, result, failures })
      )
    }
  }

  const passed = scores.filter((score) => score.pass).length
  const latencies = scores.map((score) => score.elapsedMs).sort((a, b) => a - b)
  const percentile = (fraction: number) => latencies[Math.ceil(fraction * latencies.length) - 1]
  console.log(
    JSON.stringify({
      kind: 'summary',
      conversations: Object.keys(scenarios).length,
      turns: scores.length,
      passed,
      failed: scores.length - passed,
      passRate: passed / scores.length,
      latencyMs: {
        min: latencies[0],
        p50: percentile(0.5),
        p95: percentile(0.95),
        max: latencies.at(-1),
      },
    })
  )
  if (passed !== scores.length) process.exitCode = 1
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error))
  process.exitCode = 2
})
