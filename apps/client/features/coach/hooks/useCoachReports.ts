import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useProfileDatabase } from '../../../lib/db/ProfileSQLiteProvider'
import { getProfileScope, isCurrentProfile } from '../../../lib/profileScope'
import {
  buildCoachReportPayload,
  CoachReportDraftRepository,
  isCoachReportingEnabled,
  newCoachReportDraftId,
  submitCoachReport,
  type CoachReportDraft,
  type CoachReportReason,
} from '../../../../../coach/src/reporting'

export interface CoachReportSubmissionInput {
  draftId?: string
  reason: CoachReportReason
  note: string
  responseExcerpt: string
  includeResponse: boolean
  createdAt?: string
}

export interface CoachReportSubmissionOutcome {
  ok: boolean
  savedDraft?: boolean
  message: string
}

export function useCoachReports() {
  const db = useProfileDatabase()
  const enabled = isCoachReportingEnabled()
  const repository = useMemo(() => new CoachReportDraftRepository(db), [db])
  const scope = useRef(getProfileScope())
  const [drafts, setDrafts] = useState<CoachReportDraft[]>([])
  const [submitting, setSubmitting] = useState(false)
  const [reportNotice, setReportNotice] = useState('')

  const refreshDrafts = useCallback(async () => {
    const owner = scope.current
    const next = await repository.list()
    if (isCurrentProfile(owner)) {
      setDrafts(next)
    }
  }, [repository])

  useEffect(() => {
    scope.current = getProfileScope()
    void refreshDrafts()
  }, [refreshDrafts])

  const saveDraft = useCallback(
    async (input: CoachReportSubmissionInput): Promise<void> => {
      const owner = scope.current
      const createdAt = input.createdAt ?? new Date().toISOString()
      const payload = buildCoachReportPayload({
        reason: input.reason,
        note: input.note,
        responseExcerpt: input.responseExcerpt,
        includeResponse: input.includeResponse,
        createdAt,
      })
      const draft: CoachReportDraft = {
        id: input.draftId ?? newCoachReportDraftId(),
        createdAt,
        payload,
      }
      await repository.save(draft)
      await refreshDrafts()
      if (isCurrentProfile(owner)) {
        setReportNotice('Report saved as a draft. You can review and send it from Coach history.')
      }
    },
    [repository, refreshDrafts]
  )

  const deleteDraft = useCallback(
    async (id: string): Promise<void> => {
      await repository.delete(id)
      await refreshDrafts()
    },
    [repository, refreshDrafts]
  )

  const submitReport = useCallback(
    async (input: CoachReportSubmissionInput): Promise<CoachReportSubmissionOutcome> => {
      const owner = scope.current
      const createdAt = input.createdAt ?? new Date().toISOString()
      const payload = buildCoachReportPayload({
        reason: input.reason,
        note: input.note,
        responseExcerpt: input.responseExcerpt,
        includeResponse: input.includeResponse,
        createdAt,
      })

      setSubmitting(true)
      try {
        const result = await submitCoachReport(payload)
        if (result.ok) {
          if (input.draftId) {
            await repository.delete(input.draftId)
            await refreshDrafts()
          }
          const message = 'Report sent. Thank you for helping improve Coach.'
          if (isCurrentProfile(owner)) setReportNotice(message)
          return { ok: true, message }
        }

        let savedDraft = false
        if (result.kind !== 'unconfigured') {
          await repository.save({
            id: input.draftId ?? newCoachReportDraftId(),
            createdAt,
            payload,
          })
          await refreshDrafts()
          savedDraft = true
        }
        if (isCurrentProfile(owner)) setReportNotice(result.message)
        return { ok: false, savedDraft, message: result.message }
      } finally {
        if (isCurrentProfile(owner)) setSubmitting(false)
      }
    },
    [repository, refreshDrafts]
  )

  return {
    enabled,
    drafts,
    submitting,
    reportNotice,
    clearNotice: () => setReportNotice(''),
    submitReport,
    saveDraft,
    deleteDraft,
  }
}
