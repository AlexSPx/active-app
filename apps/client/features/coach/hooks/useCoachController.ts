import { useCallback, useEffect, useRef, useState } from 'react'
import { AppState } from 'react-native'
import { useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '../../../lib/queryKeys'
import { launchFacade } from '../../launch/launchFacade'
import { createReviewSaver, newReviewId, reviewOwnerIsCurrent } from '../reviewSave'
import {
  useProfileDatabase,
  useProfileDatabaseCleanup,
} from '../../../lib/db/ProfileSQLiteProvider'
import { getProfileScope, isCurrentProfile } from '../../../lib/profileScope'
import { CoachHistoryRepository } from '../../../lib/repositories/CoachHistoryRepository'
import {
  CoachLibraryRepository,
  previewCoachLibraryEdit,
} from '../../../lib/repositories/CoachLibraryRepository'
import { useAuthStore } from '../../../stores/authStore'
import {
  applyWorkoutFollowUp,
  coachConversationContext,
  runConstrainedCoachTurn,
} from '../constrainedTurn'
import { coachInstructions } from '../prompts'
import { boundedCoachSession, coachMaxOutputTokens, coachTurnTimeoutMs } from '../session'
import { llamaCoachRuntime } from '../runtime/llamaRuntime'
import { deleteCoachModel, downloadCoachModel, getVerifiedModel } from '../runtime/modelFiles'
import type { ModelFileResult } from '../runtime/modelFiles.native'
import {
  activeCoachModel as model,
  getGeneralDevModelFiles,
  getProgressionModelFiles,
  progressionExtractionModel,
  progressionOnly,
  type CoachArtifactManifest,
} from '../runtime/modelManifest'
import type { CoachProgressionExtractor, VerifiedCoachArtifact } from '../runtime/types'
import { coachResponseSchema, type CoachResponse, type CoachReview } from '../contracts'
import {
  CoachConversationRepository,
  formatCoachMetric,
  type ConversationItem,
  type ConversationSummary,
} from '../conversations'
import { exerciseCatalog } from '../../../lib/exercises/catalog'

type Item = ConversationItem
type Status = 'checking' | 'download' | 'loading' | 'ready' | 'generating' | 'error' | 'unavailable'
const progressionFiles = getProgressionModelFiles(
  progressionOnly
    ? process.env.EXPO_PUBLIC_COACH_PROGRESSION_LOCAL_BASE_URL
    : process.env.EXPO_PUBLIC_COACH_PROGRESSION_BASE_URL,
  progressionOnly
    ? process.env.EXPO_PUBLIC_COACH_PROGRESSION_LOCAL_ADAPTER_URL
    : process.env.EXPO_PUBLIC_COACH_PROGRESSION_ADAPTER_URL
)
const canReviewProgression = !!progressionFiles || __DEV__
const generalDev = getGeneralDevModelFiles(process.env.EXPO_PUBLIC_COACH_GENERAL_DEV_ADAPTER_URL)
const generalFiles = progressionOnly ? undefined : generalDev ?? { base: model, adapter: undefined }
const manifests = [...new Map(
  [generalFiles?.base, generalFiles?.adapter, progressionFiles?.base, progressionFiles?.adapter]
    .flatMap((file) => file ? [[file.sha256, file] as const] : [])
).values()]
const overallBytes = manifests.reduce((total, file) => total + file.byteSize, 0)

type GeneralArtifacts = { base: VerifiedCoachArtifact; adapter?: VerifiedCoachArtifact }
type ProgressionArtifacts = { base: VerifiedCoachArtifact; adapter: VerifiedCoachArtifact }
type CoachArtifacts =
  | { general: GeneralArtifacts; progression?: ProgressionArtifacts }
  | { general?: never; progression: ProgressionArtifacts }

function loadGeneralModel({ base, adapter }: GeneralArtifacts) {
  return llamaCoachRuntime.load(base, adapter ? { adapter, settings: model.settings } : undefined)
}

export function useCoachController() {
  const db = useProfileDatabase()
  const queryClient = useQueryClient()
  const [saving, setSaving] = useState(false)
  const [saveNotice, setSaveNotice] = useState('')
  const saver = useRef<ReturnType<typeof createReviewSaver> | null>(null)
  const savingEpoch = useRef<number | null>(null)
  const transitioning = useAuthStore((s) => s.isProfileTransitioning || s.isDeviceDataErasing)
  const [status, setStatus] = useState<Status>('checking')
  const [notice, setNotice] = useState('')
  const [progress, setProgress] = useState(0)
  const [progressPhase, setProgressPhase] = useState<'download' | 'verify'>('verify')
  const [items, setItems] = useState<Item[]>([])
  const [draft, setDraft] = useState('')
  const draftRef = useRef('')
  const draftTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const scrollTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const offsets = useRef(new Map<string, number>())
  const itemsRef = useRef(items)
  itemsRef.current = items
  const [scrollOffset, setScrollOffset] = useState(0)
  const epoch = useRef(0)
  const abort = useRef<AbortController | null>(null)
  const disposal = useRef<Promise<void>>(Promise.resolve())
  const active = useRef<ReturnType<typeof boundedCoachSession> | null>(null)
  const artifacts = useRef<CoachArtifacts | null>(null)
  const scope = useRef(getProfileScope())
  const operations = useRef(new Set<Promise<unknown>>())
  const preparation = useRef<Promise<void>>(Promise.resolve())
  const track = useCallback(<T>(promise: Promise<T>): Promise<T> => {
    operations.current.add(promise)
    void promise.then(
      () => operations.current.delete(promise),
      () => operations.current.delete(promise)
    )
    return promise
  }, [])

  const [history, setHistory] = useState<ConversationSummary[]>([])
  const conversationId = useRef<string | null>(null)
  const historyEpoch = useRef(0)
  const generatingConversation = useRef<string | null>(null)
  const writes = useRef<Promise<void>>(Promise.resolve())
  const reviewSaves = useRef(new Set<Promise<unknown>>())
  const refreshHistory = useCallback(async () => {
    const owner = scope.current
    const list = await new CoachConversationRepository(db).list()
    if (isCurrentProfile(owner)) setHistory(list)
  }, [db])
  const persist = useCallback(
    (id: string, next: Item[], input = draftRef.current, offset = offsets.current.get(id) ?? 0) => {
      const owner = scope.current
      writes.current = writes.current
        .catch(() => {})
        .then(async () => {
          if (!isCurrentProfile(owner)) return
          await new CoachConversationRepository(db).save(id, next, input, offset)
          if (isCurrentProfile(owner)) await refreshHistory()
        })
        .catch(() => {
          if (isCurrentProfile(owner))
            setNotice('Could not save conversation history on this device.')
        })
      track(writes.current)
    },
    [db, refreshHistory, track]
  )

  const clear = useCallback(() => {
    generatingConversation.current = null
    epoch.current++
    abort.current?.abort()
    abort.current = null
    artifacts.current = null
    const old = active.current
    active.current = null
    if (old) disposal.current = disposal.current.then(() => old.session.dispose()).catch(() => {})
  }, [])
  const closeProfile = useCallback(async () => {
    clear()
    saver.current = null
    await Promise.allSettled([...operations.current, preparation.current, disposal.current])
    await disposal.current
  }, [clear])
  useProfileDatabaseCleanup(closeProfile)
  const prepare = useCallback(
    (download = false) => {
      clear()
      setNotice('')
      setProgress(0)
      setProgressPhase('verify')
      const id = epoch.current
      const controller = new AbortController()
      abort.current = controller
      const current = () =>
        id === epoch.current && !controller.signal.aborted && isCurrentProfile(scope.current)
      setStatus('checking')
      const previous = preparation.current
      const run = async () => {
        try {
          await previous
          await disposal.current
          if (!current()) return
          if (progressionOnly && !progressionFiles) {
            setNotice('Set both progression model URLs in Metro and reload.')
            setStatus('unavailable')
            return
          }
          let checkedBytes = 0
          const report = (bytes: number, total: number, manifest: CoachArtifactManifest) => {
            if (current())
              setProgress((checkedBytes + (total ? (bytes / total) * manifest.byteSize : 0)) / overallBytes)
          }
          const getFile = async (manifest: CoachArtifactManifest): Promise<ModelFileResult> =>
            download
              ? await downloadCoachModel(manifest, {
                  signal: controller.signal,
                  onProgress: (phase, n, total) => {
                    if (current()) {
                      setProgressPhase(phase)
                      report(n, total, manifest)
                    }
                  },
                })
              : await getVerifiedModel(manifest, controller.signal, (n, total) => {
                  report(n, total, manifest)
                })
          const verified = new Map<string, VerifiedCoachArtifact>()
          for (const manifest of manifests) {
            const file = await getFile(manifest)
            if (!current()) return
            if (file.kind === 'failure') {
              setNotice(file.message)
              setStatus(
                file.code === 'unavailable'
                  ? 'unavailable'
                  : file.code === 'invalid_artifact' && !download
                    ? 'download'
                    : 'error'
              )
              return
            }
            checkedBytes += manifest.byteSize
            verified.set(manifest.sha256, file.artifact)
          }
          const base = progressionFiles && verified.get(progressionFiles.base.sha256)
          const adapter = progressionFiles && verified.get(progressionFiles.adapter.sha256)
          const progression = base && adapter ? { base, adapter } : undefined
          if (!generalFiles) {
            if (!progression) throw new Error('Progression model files were not verified.')
            artifacts.current = { progression }
            setStatus('ready')
            return
          }
          const generalBase = verified.get(generalFiles.base.sha256)
          const generalAdapter = generalFiles.adapter && verified.get(generalFiles.adapter.sha256)
          if (!generalBase || (generalFiles.adapter && !generalAdapter))
            throw new Error('Coach model files were not verified.')
          const general = { base: generalBase, adapter: generalAdapter }
          setStatus('loading')
          const loaded = await loadGeneralModel(general)
          if (!current()) {
            if (loaded.kind === 'ready') await loaded.session.dispose()
            return
          }
          if (loaded.kind === 'failure') {
            setNotice(loaded.message)
            setStatus(loaded.code === 'unavailable' ? 'unavailable' : 'error')
            return
          }
          const session = boundedCoachSession(loaded.session)
          active.current = session
          await session.session.appendSystemMessage(coachInstructions)
          if (current()) {
            artifacts.current = { general, progression }
            setStatus('ready')
          }
        } catch {
          if (current()) {
            setNotice('Could not prepare the local coach.')
            setStatus('error')
          }
        }
      }
      const next = run()
      preparation.current = next
      return next
    },
    [clear]
  )

  useEffect(() => {
    const unsubscribe = useAuthStore.subscribe((state) => {
      if (state.isProfileTransitioning || state.isDeviceDataErasing) {
        clear()
        saver.current = null
        conversationId.current = null
        setHistory([])
        setItems([])
        setDraft('')
        setSaveNotice('')
      }
    })
    if (transitioning) {
      clear()
      saver.current = null
      setSaveNotice('')
      setItems([])
      setDraft('')
      return unsubscribe
    }
    scope.current = getProfileScope()
    const owner = scope.current
    const current = () =>
      (savingEpoch.current === null || savingEpoch.current === epoch.current) &&
      reviewOwnerIsCurrent(
        owner,
        useAuthStore.getState().isProfileTransitioning ||
          useAuthStore.getState().isDeviceDataErasing
      )
    saver.current = createReviewSaver(db, owner, current)
    void prepare()
    void refreshHistory().catch(() => setNotice('Could not load conversation history.'))
    const flushScroll = () => {
      if (scrollTimer.current) clearTimeout(scrollTimer.current)
      scrollTimer.current = null
      const id = conversationId.current
      if (id && offsets.current.has(id)) persist(id, itemsRef.current)
    }
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background') flushScroll()
    })
    return () => {
      flushScroll()
      subscription.remove()
      unsubscribe()
      clear()
    }
  }, [clear, prepare, transitioning, db, track, refreshHistory, persist])

  const send = useCallback(
    async (choice?: string) => {
      const message = (choice ?? draft).trim()
      const verified = artifacts.current
      const owner = scope.current
      if (!message || !verified || status !== 'ready' ||
        generatingConversation.current || !isCurrentProfile(owner)) return
      const requestMessage = progressionOnly ? message : applyWorkoutFollowUp(message, items)
      const id = epoch.current
      const controller = new AbortController()
      abort.current = controller
      const current = () =>
        id === epoch.current && !controller.signal.aborted && isCurrentProfile(owner)
      if (draftTimer.current) clearTimeout(draftTimer.current)
      draftTimer.current = null
      setDraft('')
      draftRef.current = ''
      const conversation = conversationId.current ?? newReviewId()
      conversationId.current = conversation
      generatingConversation.current = conversation
      const withUser: Item[] = [...items, { kind: 'user', text: message }]
      itemsRef.current = withUser
      setItems(withUser)
      persist(conversation, withUser)
      setStatus('generating')
      setNotice('')
      const timeout = setTimeout(() => {
        if (id !== epoch.current) return
        clear()
        setNotice('Generation timed out. Start a new conversation.')
        setStatus('error')
      }, coachTurnTimeoutMs)
      const historyRepository = new CoachHistoryRepository(db)
      const last = items.at(-1)
      const previous = last?.kind === 'response' && last.response.kind === 'progression_review' ? last.response : undefined
      const getGeneralSession = async () => {
        const existing = active.current
        if (!current()) throw new Error('The coach request was interrupted.')
        if (existing) {
          if (items.length) await existing.session.appendUserMessage(coachConversationContext(items))
          return existing.session
        }
        if (!verified.general) throw new Error('The general Coach model is unavailable.')
        const loaded = await loadGeneralModel(verified.general)
        if (loaded.kind === 'failure') throw new Error(loaded.message)
        if (!current()) {
          await loaded.session.dispose()
          throw new Error('The coach request was interrupted.')
        }
        const next = boundedCoachSession(loaded.session)
        active.current = next
        await next.session.appendSystemMessage(coachInstructions)
        if (items.length) await next.session.appendUserMessage(coachConversationContext(items))
        return next.session
      }
      const extract: CoachProgressionExtractor = async (prompt, request) => {
        if (!current())
          return { kind: 'failure', code: 'cancelled', message: 'The coach request was interrupted.' }
        if (!verified.progression)
          return { kind: 'failure', code: 'unavailable', message: 'Automatic progression prefill is unavailable.' }
        const general = active.current
        active.current = null
        if (general) {
          const release = disposal.current.then(() => general.session.dispose())
          disposal.current = release.catch(() => {})
          try {
            await release
          } catch {
            return { kind: 'failure', code: 'runtime_error', message: 'Could not release the Coach model.' }
          }
        }
        if (!current())
          return { kind: 'failure', code: 'cancelled', message: 'The coach request was interrupted.' }
        const loaded = await llamaCoachRuntime.load(verified.progression.base, {
          adapter: verified.progression.adapter,
          settings: progressionExtractionModel.settings,
        })
        if (loaded.kind === 'failure')
          return { kind: 'failure', code: 'runtime_error', message: loaded.message }
        try {
          if (!current())
            return { kind: 'failure', code: 'cancelled', message: 'The coach request was interrupted.' }
          await loaded.session.appendUserMessage(prompt)
          return await loaded.session.generate(request)
        } finally {
          await loaded.session.dispose()
        }
      }
      try {
        const result = await track(
          runConstrainedCoachTurn({
            message: requestMessage,
            libraryMessage: message,
            previousStartingLoad: last?.kind === 'response' && last.response.kind === 'starting_load' ? last.response : undefined,
            progression: canReviewProgression ? { previous, extract, only: progressionOnly } : undefined,
            priorUserMessages: items.flatMap(item => item.kind === 'user' ? [item.text] : []),
            session: getGeneralSession,
            signal: controller.signal,
            isCurrentProfile: () => isCurrentProfile(owner),
            maxOutputTokens: coachMaxOutputTokens,
            readHistory: (query) => historyRepository.readHistory(query),
            readLibrary: () => new CoachLibraryRepository(db).read(),
            previewLibraryEdit: previewCoachLibraryEdit,
          })
        )
        clearTimeout(timeout)
        if (id !== epoch.current || !isCurrentProfile(owner)) return
        if (result.kind === 'response' && !controller.signal.aborted) {
          const metrics = new Map<string, string>()
          for (const metric of result.metrics ?? []) {
            const formatted = formatCoachMetric(metric)
            if (formatted) metrics.set(formatted.id, formatted.text)
          }
          const names = new Map<string, string>()
          for (const exercise of (result.response.kind === 'workout_draft'
            ? [result.response.workout]
            : result.response.kind === 'routine_draft'
              ? result.response.workouts
              : []
          ).flatMap((workout) => workout.exercises)) {
            const entry = exerciseCatalog.find((item) => item.id === exercise.catalogId)
            if (entry) names.set(entry.id, entry.name)
          }
          const reply: Item = {
            kind: 'response',
            response: result.response,
            reviewId: newReviewId(),
            request: requestMessage,
            details: {
              metrics,
              names,
              evidence: new Map(),
            },
          }
          await writes.current
          if (!current()) return
          const repository = new CoachConversationRepository(db)
          const latest = await repository.load(conversation)
          if (!latest || !current()) return
          const input = await repository.loadDraft(conversation)
          const offset = await repository.loadScrollOffset(conversation)
          if (!current()) return
          const next = [...latest, reply]
          if (conversationId.current === conversation) {
            itemsRef.current = next
            setItems(next)
          }
          persist(
            conversation,
            next,
            conversationId.current === conversation ? draftRef.current : input,
            conversationId.current === conversation
              ? (offsets.current.get(conversation) ?? 0)
              : offset
          )
          generatingConversation.current = null
          if (conversationId.current === conversation) setStatus('ready')
          else void prepare()
        } else {
          generatingConversation.current = null
          clear()
          setNotice(
            controller.signal.aborted
              ? 'Generation cancelled or timed out. Start a new conversation.'
              : result.kind === 'failure'
                ? result.message
                : 'Generation cancelled.'
          )
          setStatus('error')
        }
      } catch {
        clearTimeout(timeout)
        if (current()) {
          clear()
          setNotice('Could not continue this conversation. Retry to continue.')
          setStatus('error')
        }
      }
    },
    [clear, db, draft, items, status, track, persist, prepare]
  )
  const cancel = useCallback(() => {
    clear()
    setNotice('Cancelled. Start a new conversation to continue.')
    setStatus('error')
  }, [clear])
  const newConversation = useCallback(() => {
    historyEpoch.current++
    if (scrollTimer.current) {
      clearTimeout(scrollTimer.current)
      scrollTimer.current = null
      if (conversationId.current) persist(conversationId.current, items)
    }
    if (draftTimer.current) {
      clearTimeout(draftTimer.current)
      if (conversationId.current) persist(conversationId.current, items, draftRef.current)
    }
    draftTimer.current = null
    conversationId.current = null
    draftRef.current = ''
    setScrollOffset(0)
    setItems([])
    setDraft('')
    setSaveNotice('')
    if (!generatingConversation.current) void prepare()
  }, [prepare, persist, items])
  const openConversation = useCallback(
    async (id: string) => {
      if (scrollTimer.current) {
        clearTimeout(scrollTimer.current)
        scrollTimer.current = null
        if (conversationId.current) persist(conversationId.current, items)
      }
      if (draftTimer.current) {
        clearTimeout(draftTimer.current)
        if (conversationId.current) persist(conversationId.current, items, draftRef.current)
      }
      draftTimer.current = null
      const owner = scope.current
      const requestEpoch = epoch.current
      const historyRequest = ++historyEpoch.current
      try {
        await writes.current
        const repository = new CoachConversationRepository(db)
        const loaded = await repository.load(id)
        const input = await repository.loadDraft(id)
        const offset = await repository.loadScrollOffset(id)
        if (
          !loaded ||
          requestEpoch !== epoch.current ||
          historyRequest !== historyEpoch.current ||
          !isCurrentProfile(owner)
        )
          return
        conversationId.current = id
        offsets.current.set(id, offset)
        setScrollOffset(offset)
        setItems(loaded)
        draftRef.current = input
        setDraft(input)
        setSaveNotice('')
        if (!generatingConversation.current) void prepare()
      } catch {
        if (isCurrentProfile(owner)) setNotice('Could not open conversation.')
      }
    },
    [db, prepare, persist, items]
  )
  const deleteConversation = useCallback(
    async (id: string) => {
      historyEpoch.current++
      if (generatingConversation.current === id) {
        generatingConversation.current = null
        clear()
        void prepare()
      }
      if (conversationId.current === id) newConversation()
      const pendingSaves = [...reviewSaves.current]
      const owner = scope.current
      const deletion = writes.current
        .catch(() => {})
        .then(async () => {
          await Promise.allSettled(pendingSaves)
          if (!isCurrentProfile(owner)) return
          await new CoachConversationRepository(db).delete(id)
          await refreshHistory()
        })
      writes.current = deletion.catch(() => {
        if (isCurrentProfile(owner)) setNotice('Could not delete conversation.')
      })
      await track(writes.current)
    },
    [clear, db, newConversation, prepare, refreshHistory, track]
  )
  const updateReview = useCallback(
    (reviewId: string, response: CoachResponse) => {
      if (!coachResponseSchema.safeParse(response).success) return
      const id = conversationId.current
      if (!id) return
      const next = items.map((item) =>
        item.kind === 'response' && item.reviewId === reviewId
          ? {
              ...item,
              response,
              saved: JSON.stringify(item.response) === JSON.stringify(response) && item.saved,
            }
          : item
      )
      setItems(next)
      persist(id, next)
    },
    [items, persist]
  )
  const removeModel = useCallback(async () => {
    clear()
    setStatus('checking')
    const id = epoch.current
    await preparation.current
    await Promise.allSettled([...operations.current])
    await disposal.current
    if (id !== epoch.current) return
    try {
      for (const manifest of manifests) deleteCoachModel(manifest)
      setNotice('Coach model downloads deleted.')
      setStatus('download')
    } catch {
      setNotice('Could not delete the model. Retry after any download has stopped.')
      setStatus('error')
    }
  }, [clear])
  const saveReview = useCallback(
    async (
      review: CoachReview,
      reviewId: string,
      request?: string
    ) => {
      const save = saver.current
      const owner = scope.current
      const saveEpoch = epoch.current
      if (
        !save ||
        savingEpoch.current !== null ||
        !reviewOwnerIsCurrent(
          owner,
          useAuthStore.getState().isProfileTransitioning ||
            useAuthStore.getState().isDeviceDataErasing
        )
      )
        return
      savingEpoch.current = saveEpoch
      setSaving(true)
      setSaveNotice('')
      try {
        const pending = track(save(review, reviewId, request))
        reviewSaves.current.add(pending)
        void pending.then(
          () => reviewSaves.current.delete(pending),
          () => reviewSaves.current.delete(pending)
        )
        await pending
        if (
          saveEpoch !== epoch.current ||
          !reviewOwnerIsCurrent(
            owner,
            useAuthStore.getState().isProfileTransitioning ||
              useAuthStore.getState().isDeviceDataErasing
          )
        )
          return
        const keys = queryKeys.forOwner(owner.ownerId)
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: keys.workouts.all }),
          queryClient.invalidateQueries({ queryKey: keys.routines.all }),
        ])
        if (
          saveEpoch !== epoch.current ||
          !reviewOwnerIsCurrent(
            owner,
            useAuthStore.getState().isProfileTransitioning ||
              useAuthStore.getState().isDeviceDataErasing
          )
        )
          return
        const conversation = conversationId.current
        if (conversation)
          setItems((current) => {
            const next = current.map((item) =>
              item.kind === 'response' && item.reviewId === reviewId
                ? { ...item, saved: true }
                : item
            )
            persist(conversation, next)
            return next
          })
      } catch (error) {
        if (
          saveEpoch === epoch.current &&
          reviewOwnerIsCurrent(
            owner,
            useAuthStore.getState().isProfileTransitioning ||
              useAuthStore.getState().isDeviceDataErasing
          )
        )
          setSaveNotice(error instanceof Error ? error.message : 'Could not save the draft.')
      } finally {
        savingEpoch.current = null
        setSaving(false)
      }
    },
    [db, queryClient, track, persist]
  )
  return {
    status,
    notice,
    progress,
    progressPhase,
    canReviewProgression,
    hasProgressionModel: !!progressionFiles,
    progressionOnly,
    modelDownloadGB: (overallBytes / 1_000_000_000).toFixed(2),
    items,
    draft,
    setDraft: (value: string) => {
      draftRef.current = value
      setDraft(value)
      if (!conversationId.current && value) conversationId.current = newReviewId()
      if (draftTimer.current) clearTimeout(draftTimer.current)
      const id = conversationId.current
      if (id)
        draftTimer.current = setTimeout(() => {
          draftTimer.current = null
          persist(id, items, value)
        }, 300)
    },
    send,
    cancel,
    prepare,
    newConversation,
    openConversation,
    deleteConversation,
    history,
    currentConversationId: conversationId.current,
    scrollOffset,
    setScrollOffset: (offset: number) => {
      const id = conversationId.current
      if (!id || !Number.isFinite(offset)) return
      offsets.current.set(id, Math.max(0, offset))
      if (scrollTimer.current) clearTimeout(scrollTimer.current)
      scrollTimer.current = setTimeout(() => {
        scrollTimer.current = null
        persist(id, itemsRef.current)
      }, 300)
    },
    removeModel,
    saving,
    saveNotice,
    saveReview,
    updateReview,
    remoteUnmapped: launchFacade.api.backendMode() === 'remote',
    transitioning,
  }
}
