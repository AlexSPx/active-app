import Constants from 'expo-constants'
import { Platform } from 'react-native'
import type { SQLiteDatabase } from 'expo-sqlite'
import { z } from 'zod'
import type { CoachResponse } from './contracts'
import type { ConversationItem } from './conversations'
import { progressionReviewLines } from './progressionReview'
import { activeCoachModel, progressionExtractionModel, progressionOnly } from './runtime/modelManifest'

export const COACH_REPORT_REASONS = [
  { id: 'unsafe', label: 'Unsafe advice' },
  { id: 'inaccurate', label: 'Inaccurate' },
  { id: 'offensive', label: 'Offensive' },
  { id: 'other', label: 'Other' },
] as const

export type CoachReportReason = (typeof COACH_REPORT_REASONS)[number]['id']
export type CoachReportPlatform = 'android' | 'ios' | 'web'

export const COACH_REPORT_LIMITS = {
  note: 1000,
  responseExcerpt: 4000,
  modelId: 120,
  appVersion: 40,
  createdAt: 40,
} as const

const FIREBASE_PROJECT_ID_PATTERN = /^[a-z0-9-]+$/
const DEFAULT_SUBMIT_TIMEOUT_MS = 15000

const coachReportPayloadSchema = z.object({
  reason: z.enum(['unsafe', 'inaccurate', 'offensive', 'other']),
  note: z.string(),
  responseExcerpt: z.string(),
  modelId: z.string(),
  appVersion: z.string(),
  platform: z.enum(['android', 'ios', 'web']),
  createdAt: z.string(),
})

export type CoachReportPayload = z.infer<typeof coachReportPayloadSchema>

export interface CoachReportDraft {
  id: string
  createdAt: string
  payload: CoachReportPayload
}

export type CoachReportSubmitResult =
  | { ok: true }
  | { ok: false; kind: 'unconfigured' | 'network' | 'rejected'; message: string; status?: number }

function truncate(value: string, max: number): string {
  const trimmed = value.trim()
  return trimmed.length <= max ? trimmed : trimmed.slice(0, max)
}

export function getCoachReportProjectId(): string | null {
  const raw = Constants.expoConfig?.extra?.coachReportFirebaseProjectId
  if (typeof raw !== 'string') return null
  const trimmed = raw.trim()
  if (!trimmed || !FIREBASE_PROJECT_ID_PATTERN.test(trimmed)) return null
  return trimmed
}

export function isCoachReportingEnabled(): boolean {
  return getCoachReportProjectId() !== null
}

export function getCoachReportPlatform(): CoachReportPlatform {
  if (Platform.OS === 'android' || Platform.OS === 'ios' || Platform.OS === 'web') {
    return Platform.OS
  }
  return 'web'
}

export function getCoachReportAppVersion(): string {
  const version = Constants.expoConfig?.version
  return typeof version === 'string' && version.trim() ? truncate(version, COACH_REPORT_LIMITS.appVersion) : 'unknown'
}

export function getActiveCoachReportModelId(): string {
  const id = progressionOnly
    ? progressionExtractionModel.id
    : `${activeCoachModel.id}@${activeCoachModel.revision}`
  return truncate(id, COACH_REPORT_LIMITS.modelId)
}

export function formatCoachResponseForReport(
  response: CoachResponse,
  resolveExerciseName?: (catalogId: string) => string
): string {
  const nameOf = (catalogId: string) => resolveExerciseName?.(catalogId) ?? catalogId
  const parts: string[] = []
  switch (response.kind) {
    case 'answer': {
      for (const block of response.blocks) {
        if (block.kind === 'text') parts.push(block.text)
      }
      if (response.limitations.length) {
        parts.push(`Limitations: ${response.limitations.join(' ')}`)
      }
      break
    }
    case 'workout_draft': {
      if (response.coachMessage) parts.push(response.coachMessage)
      parts.push(`Workout: ${response.workout.title}`)
      parts.push(
        `Exercises: ${response.workout.exercises.map((ex) => `${nameOf(ex.catalogId)} (${ex.sets.length} sets)`).join(', ')}`
      )
      if (response.assumptions.length) {
        parts.push(`Assumptions: ${response.assumptions.join(' ')}`)
      }
      break
    }
    case 'routine_draft': {
      if (response.coachMessage) parts.push(response.coachMessage)
      parts.push(`Routine: ${response.routine.title}`)
      parts.push(`Workouts: ${response.workouts.map((w) => w.title).join(', ')}`)
      if (response.assumptions.length) {
        parts.push(`Assumptions: ${response.assumptions.join(' ')}`)
      }
      break
    }
    case 'progression_review': {
      parts.push(`Progression review: ${response.exercise}`)
      parts.push(...progressionReviewLines(response))
      break
    }
    case 'starting_load':
    case 'clarification': {
      parts.push(response.question)
      break
    }
    case 'cannot_fulfill': {
      parts.push(response.reason)
      break
    }
    case 'library_edit': {
      parts.push(`Library edit: ${response.edit.target.title}`)
      parts.push(...response.edit.summary)
      break
    }
  }
  return truncate(parts.filter(Boolean).join('\n\n'), COACH_REPORT_LIMITS.responseExcerpt)
}

const OMITTED_PREFIX = '[Earlier messages omitted]\n\n'

export function formatCoachConversationForReport(
  items: readonly ConversationItem[],
  resolveExerciseName?: (
    catalogId: string,
    item: Extract<ConversationItem, { kind: 'response' }>
  ) => string
): string {
  const entries = items
    .map((item) => {
      if (item.kind === 'user') {
        const text = item.text.trim()
        return text ? `You:\n${text}` : ''
      }
      const text = formatCoachResponseForReport(
        item.response,
        resolveExerciseName ? (id) => resolveExerciseName(id, item) : undefined
      )
      return text ? `Coach:\n${text}` : ''
    })
    .filter(Boolean)

  if (!entries.length) return ''
  const full = entries.join('\n\n')
  if (full.length <= COACH_REPORT_LIMITS.responseExcerpt) return full

  const budget = COACH_REPORT_LIMITS.responseExcerpt - OMITTED_PREFIX.length
  const kept: string[] = []
  let used = 0
  for (let i = entries.length - 1; i >= 0; i--) {
    const entry = entries[i]
    const sep = kept.length > 0 ? 2 : 0
    if (used + sep + entry.length <= budget) {
      kept.unshift(entry)
      used += sep + entry.length
    } else if (kept.length === 0) {
      kept.unshift(entry.slice(0, budget))
      break
    } else {
      break
    }
  }
  return `${OMITTED_PREFIX}${kept.join('\n\n')}`
}

export function sanitizeCoachReportPayload(payload: CoachReportPayload): CoachReportPayload {
  return {
    reason: payload.reason,
    note: truncate(payload.note, COACH_REPORT_LIMITS.note),
    responseExcerpt: truncate(payload.responseExcerpt, COACH_REPORT_LIMITS.responseExcerpt),
    modelId: truncate(payload.modelId || getActiveCoachReportModelId(), COACH_REPORT_LIMITS.modelId),
    appVersion: truncate(payload.appVersion || getCoachReportAppVersion(), COACH_REPORT_LIMITS.appVersion),
    platform: payload.platform,
    createdAt: truncate(payload.createdAt || new Date().toISOString(), COACH_REPORT_LIMITS.createdAt),
  }
}

export function buildCoachReportPayload(input: {
  reason: CoachReportReason
  note: string
  responseExcerpt: string
  includeResponse: boolean
  createdAt?: string
}): CoachReportPayload {
  return sanitizeCoachReportPayload({
    reason: input.reason,
    note: input.note,
    responseExcerpt: input.includeResponse ? input.responseExcerpt : '',
    modelId: getActiveCoachReportModelId(),
    appVersion: getCoachReportAppVersion(),
    platform: getCoachReportPlatform(),
    createdAt: input.createdAt ?? new Date().toISOString(),
  })
}

export function buildFirestoreReportDocument(payload: CoachReportPayload) {
  const clean = sanitizeCoachReportPayload(payload)
  return {
    fields: {
      reason: { stringValue: clean.reason },
      note: { stringValue: clean.note },
      responseExcerpt: { stringValue: clean.responseExcerpt },
      modelId: { stringValue: clean.modelId },
      appVersion: { stringValue: clean.appVersion },
      platform: { stringValue: clean.platform },
      createdAt: { stringValue: clean.createdAt },
    },
  }
}

export function firestoreCoachReportEndpoint(projectId: string): string {
  return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/(default)/documents/coach_reports`
}

export async function submitCoachReport(
  payload: CoachReportPayload,
  options?: {
    projectId?: string | null
    fetchImpl?: typeof fetch
    timeoutMs?: number
  }
): Promise<CoachReportSubmitResult> {
  const projectId = options && 'projectId' in options ? options.projectId : getCoachReportProjectId()
  if (!projectId || !FIREBASE_PROJECT_ID_PATTERN.test(projectId)) {
    return {
      ok: false,
      kind: 'unconfigured',
      message: 'Reporting is not configured for this build.',
    }
  }

  const fetchFn = options?.fetchImpl ?? fetch
  const timeoutMs = options?.timeoutMs ?? DEFAULT_SUBMIT_TIMEOUT_MS
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)

  try {
    const response = await fetchFn(firestoreCoachReportEndpoint(projectId), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(buildFirestoreReportDocument(payload)),
      signal: controller.signal,
    })

    if (response.ok) {
      return { ok: true }
    }

    if (response.status === 429 || response.status >= 500) {
      return {
        ok: false,
        kind: 'network',
        status: response.status,
        message: 'Could not reach the reporting service right now. Saved as a draft so you can try again later.',
      }
    }

    return {
      ok: false,
      kind: 'rejected',
      status: response.status,
      message: 'Report could not be submitted. Saved as a draft so you can edit or try again later.',
    }
  } catch {
    return {
      ok: false,
      kind: 'network',
      message: 'You appear to be offline. Saved as a draft so you can review and send it later from Coach history.',
    }
  } finally {
    clearTimeout(timer)
  }
}

export function newCoachReportDraftId(): string {
  return `report-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

export function reasonLabel(reason: CoachReportReason): string {
  return COACH_REPORT_REASONS.find((item) => item.id === reason)?.label ?? 'Other'
}

export class CoachReportDraftRepository {
  constructor(private readonly db: SQLiteDatabase) {}

  async list(): Promise<CoachReportDraft[]> {
    try {
      const rows = await this.db.getAllAsync<{
        id: string
        created_at: string
        payload_json: string
      }>('SELECT id, created_at, payload_json FROM coach_report_drafts ORDER BY created_at DESC')

      return rows.flatMap((row) => {
        try {
          const parsed = coachReportPayloadSchema.safeParse(JSON.parse(row.payload_json))
          if (!parsed.success) return []
          return [
            {
              id: row.id,
              createdAt: row.created_at,
              payload: sanitizeCoachReportPayload(parsed.data),
            },
          ]
        } catch {
          return []
        }
      })
    } catch {
      return []
    }
  }

  async save(draft: CoachReportDraft): Promise<void> {
    const clean = sanitizeCoachReportPayload(draft.payload)
    await this.db.runAsync(
      'INSERT INTO coach_report_drafts (id, created_at, payload_json) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET created_at = excluded.created_at, payload_json = excluded.payload_json',
      draft.id,
      draft.createdAt,
      JSON.stringify(clean)
    )
  }

  async delete(id: string): Promise<void> {
    await this.db.runAsync('DELETE FROM coach_report_drafts WHERE id = ?', id)
  }
}
