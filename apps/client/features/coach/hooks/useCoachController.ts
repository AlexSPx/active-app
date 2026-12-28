import { useSettingsStore } from '../../settings/stores/settingsStore'
import { isExpansionRequest } from '../../../../../coach/src/v2/routineExpansion'
import { coachDownloadGB, generalFiles, manifests, overallBytes, progressionFiles } from '../../../../../coach/src/runtime/coachDownloads'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AppState } from 'react-native'
import { useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '../../../lib/queryKeys'
import { launchFacade } from '../../launch/launchFacade'
import { createReviewSaver, newReviewId, reviewOwnerIsCurrent } from '../../../../../coach/src/reviewSave'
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
import { runLibraryTurn } from '../../../../../coach/src/libraryTurn'
import { runProgressionReview } from '../../../../../coach/src/progressionReview'
import { runStartingLoad } from '../../../../../coach/src/startingLoad'
import { useRunningWorkoutStore, type RunningWorkoutExercise } from '../../workout-session/stores/runningWorkoutStore'
import { liveWorkoutIntent } from '../../../../../coach/src/liveWorkout'
import { interpretLiveMessage, type LiveRoute } from '../../../../../coach/src/liveIntent'
import { liveReply, type LiveChange } from '../../../../../coach/src/liveChat'
import { checkAcuteSafety, runCoachV2Turn } from '../../../../../coach/src/v2/coachLoop'
import { createLocalCoachBrain } from '../../../../../coach/src/v2/localCoachBrain'
import type { CoachState } from '../../../../../coach/src/v2/types'
import { coachInstructions } from '../../../../../coach/src/prompts'
import { boundedCoachSession, coachMaxOutputTokens, coachTurnTimeoutMs } from '../../../../../coach/src/session'
import { llamaCoachRuntime } from '../../../../../coach/src/runtime/llamaRuntime'
import {
  deleteCoachModel,
  downloadCoachModel,
  getVerifiedModel,
  pruneUnusedCoachModels,
} from '../../../../../coach/src/runtime/modelFiles'
import type { ModelFileResult } from '../../../../../coach/src/runtime/modelFiles.native'
import {
  activeCoachModel as model,
  progressionExtractionModel,
  progressionOnly,
  type CoachArtifactManifest,
} from '../../../../../coach/src/runtime/modelManifest'
import type { CoachProgressionExtractor, CoachRuntimeSession, VerifiedCoachArtifact } from '../../../../../coach/src/runtime/types'
import { coachResponseSchema, type CoachResponse, type CoachReview } from '../../../../../coach/src/contracts'
import {
  CoachConversationRepository,
  formatCoachMetric,
  type ConversationItem,
  type ConversationSummary,
} from '../../../../../coach/src/conversations'
import { exerciseCatalog } from '../../../lib/exercises/catalog'

type Item = ConversationItem
type Status = 'checking' | 'download' | 'loading' | 'ready' | 'generating' | 'error' | 'unavailable'
const canReviewProgression = !!progressionFiles || __DEV__

type GeneralArtifacts = { base: VerifiedCoachArtifact; adapter?: VerifiedCoachArtifact }
type ProgressionArtifacts = { base: VerifiedCoachArtifact; adapter: VerifiedCoachArtifact }
type CoachArtifacts =
  | { general: GeneralArtifacts; progression?: ProgressionArtifacts }
  | { general?: never; progression: ProgressionArtifacts }

function loadGeneralModel({ base, adapter }: GeneralArtifacts, signal?: AbortSignal) {
  return llamaCoachRuntime.load(
    base,
    adapter ? { adapter, settings: model.settings, signal } : signal ? { signal } : undefined
  )
}

export function useCoachController(initialDraft = '') {
  const db = useProfileDatabase()
  const queryClient = useQueryClient()
  const [saving, setSaving] = useState(false)
  const [saveNotice, setSaveNotice] = useState('')
  const saver = useRef<ReturnType<typeof createReviewSaver> | null>(null)
  const savingEpoch = useRef<number | null>(null)
  const transitioning = useAuthStore((s) => s.isProfileTransitioning || s.isDeviceDataErasing)
  const [status, setStatus] = useState<Status>('checking')
  const [notice, setNotice] = useState('')
  const [retryDownload, setRetryDownload] = useState(false)
  const [progress, setProgress] = useState(0)
  const [progressPhase, setProgressPhase] = useState<'download' | 'verify'>('verify')
  const [items, setItems] = useState<Item[]>([])
  const [draft, setDraft] = useState(initialDraft)
  const draftRef = useRef(initialDraft)
  const draftTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const scrollTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const offsets = useRef(new Map<string, number>())
  const itemsRef = useRef(items)
  useEffect(() => {
    itemsRef.current = items
  }, [items])
  const [scrollOffset, setScrollOffset] = useState(0)
  const epoch = useRef(0)
  const abort = useRef<AbortController | null>(null)
  const disposal = useRef<Promise<void>>(Promise.resolve())
  const sessionReset = useRef<Promise<void>>(Promise.resolve())
  const active = useRef<ReturnType<typeof boundedCoachSession> | null>(null)
  const sessionSyncedCount = useRef(0)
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
  const [currentConversationId, setCurrentConversationId] = useState<string | null>(null)
  const setActiveConversationId = useCallback((id: string | null) => {
    conversationId.current = id
    setCurrentConversationId(id)
  }, [])
  const historyEpoch = useRef(0)
  const generatingConversation = useRef<string | null>(null)
  const writes = useRef<Promise<void>>(Promise.resolve())
  const reviewSaves = useRef(new Set<Promise<unknown>>())
  const conversationRepository = useMemo(() => new CoachConversationRepository(db), [db])
  const refreshHistory = useCallback(async () => {
    const owner = scope.current
    const list = await conversationRepository.list()
    if (isCurrentProfile(owner)) setHistory(list)
  }, [conversationRepository])
  const persist = useCallback(
    (id: string, next: Item[], input = draftRef.current, offset = offsets.current.get(id) ?? 0) => {
      const owner = scope.current
      writes.current = writes.current
        .catch(() => {})
        .then(async () => {
          if (!isCurrentProfile(owner)) return
          await conversationRepository.save(id, next, input, offset)
          if (isCurrentProfile(owner)) await refreshHistory()
        })
        .catch(() => {
          if (isCurrentProfile(owner))
            setNotice('Could not save conversation history on this device.')
        })
      track(writes.current)
    },
    [conversationRepository, refreshHistory, track]
  )

  const cancelPendingTimers = useCallback(() => {
    if (draftTimer.current) {
      clearTimeout(draftTimer.current)
      draftTimer.current = null
    }
    if (scrollTimer.current) {
      clearTimeout(scrollTimer.current)
      scrollTimer.current = null
    }
  }, [])
  const flushCurrentConversation = useCallback(() => {
    const hadPending = !!scrollTimer.current || !!draftTimer.current
    cancelPendingTimers()
    if (hadPending && conversationId.current) {
      persist(conversationId.current, itemsRef.current, draftRef.current)
    }
  }, [cancelPendingTimers, persist])
  const clear = useCallback(() => {
    generatingConversation.current = null
    epoch.current++
    abort.current?.abort()
    abort.current = null
    artifacts.current = null
    const old = active.current
    active.current = null
    sessionSyncedCount.current = 0
    if (old) disposal.current = disposal.current.then(() => old.session.dispose()).catch(() => {})
  }, [])
  const resetProfileState = useCallback(() => {
    cancelPendingTimers()
    historyEpoch.current++
    clear()
    saver.current = null
    setActiveConversationId(null)
    offsets.current.clear()
    draftRef.current = ''
    itemsRef.current = []
    setHistory([])
    setItems([])
    setDraft('')
    setScrollOffset(0)
    setSaveNotice('')
  }, [cancelPendingTimers, clear, setActiveConversationId])
  const releaseIdleSession = useCallback(() => {
    if (generatingConversation.current || !active.current || !artifacts.current) return
    const old = active.current
    active.current = null
    sessionSyncedCount.current = 0
    disposal.current = disposal.current.then(() => old.session.dispose()).catch(() => {})
  }, [])
  const closeProfile = useCallback(async () => {
    cancelPendingTimers()
    clear()
    saver.current = null
    await Promise.allSettled([
      ...operations.current,
      preparation.current,
      sessionReset.current,
      disposal.current,
    ])
    await disposal.current
  }, [cancelPendingTimers, clear])
  useProfileDatabaseCleanup(closeProfile)
  const prepare = useCallback(
    (download = false) => {
      clear()
      setRetryDownload(false)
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
          let lastReportedProgress = -1
          const report = (bytes: number, total: number, manifest: CoachArtifactManifest) => {
            if (!current()) return
            const ratio = total > 0 ? Math.min(1, Math.max(0, bytes / total)) : 0
            const next = Math.min(
              1,
              Math.max(0, (checkedBytes + ratio * manifest.byteSize) / overallBytes)
            )
            if (
              lastReportedProgress < 0 ||
              next === 0 ||
              next >= 1 ||
              Math.abs(next - lastReportedProgress) >= 0.005
            ) {
              lastReportedProgress = next
              setProgress(next)
            }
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
              setRetryDownload(download && file.code !== 'cancelled')
              setNotice(
                file.code === 'insufficient_space'
                  ? 'Free up storage, then retry. Coach needs space for both the download and verification.'
                  : file.code === 'invalid_artifact'
                    ? 'The model failed verification. Download a fresh copy on a reliable connection.'
                    : file.code === 'io_error' &&
                        /network|offline|connect|download/i.test(file.message)
                      ? 'Download interrupted. Check your connection, then retry the download.'
                      : file.message
              )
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
          // Never reclaim the current installation to fund a replacement. Only
          // clean up once all new artifacts have been verified and accepted.
          const cleanup = () => {
            try {
              pruneUnusedCoachModels?.(manifests)
            } catch {
              /* Cleanup can retry on next setup. */
            }
          }
          const base = progressionFiles && verified.get(progressionFiles.base.sha256)
          const adapter = progressionFiles && verified.get(progressionFiles.adapter.sha256)
          const progression = base && adapter ? { base, adapter } : undefined
          if (!generalFiles) {
            if (!progression) throw new Error('Progression model files were not verified.')
            artifacts.current = { progression }
            cleanup()
            setStatus('ready')
            return
          }
          const generalBase = verified.get(generalFiles.base.sha256)
          const generalAdapter = generalFiles.adapter && verified.get(generalFiles.adapter.sha256)
          if (!generalBase || (generalFiles.adapter && !generalAdapter))
            throw new Error('Coach model files were not verified.')
          const general = { base: generalBase, adapter: generalAdapter }
          setStatus('loading')
          const loaded = await loadGeneralModel(general, controller.signal)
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
            cleanup()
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
        resetProfileState()
      }
    })
    if (transitioning) {
      resetProfileState()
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
    void refreshHistory().catch(() => {
      if (isCurrentProfile(owner)) setNotice('Could not load conversation history.')
    })
    const flushPendingEdits = () => {
      const hadPending = !!draftTimer.current || !!scrollTimer.current
      cancelPendingTimers()
      const id = conversationId.current
      const auth = useAuthStore.getState()
      if (
        id &&
        hadPending &&
        isCurrentProfile(owner) &&
        !auth.isProfileTransitioning &&
        !auth.isDeviceDataErasing
      ) {
        persist(id, itemsRef.current, draftRef.current)
      }
    }
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background') {
        flushPendingEdits()
        releaseIdleSession()
      }
    })
    return () => {
      flushPendingEdits()
      subscription.remove()
      unsubscribe()
      clear()
    }
  }, [
    cancelPendingTimers,
    clear,
    prepare,
    releaseIdleSession,
    resetProfileState,
    transitioning,
    db,
    track,
    refreshHistory,
    persist,
  ])

  const [livePreview, setLivePreview] = useState<{
    reviewId: string
    exercises: RunningWorkoutExercise[]
    owner: ReturnType<typeof getProfileScope>
    changes: LiveChange[]
  } | null>(null)
  const send = useCallback(
    async (choice?: string) => {
      const message = (choice ?? draft).trim()
      const verified = artifacts.current
      const owner = scope.current
      if (!message || !verified || status !== 'ready' ||
        generatingConversation.current || !isCurrentProfile(owner)) return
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
      setActiveConversationId(conversation)
      generatingConversation.current = conversation
      setLivePreview(null)
      const live = useRunningWorkoutStore.getState()
      const exercises = !live.isRecording && live.runningWorkout?.exercises
      let changes: LiveChange[] | undefined
      const withUser: Item[] = [...items, { kind: 'user', text: message }]
      itemsRef.current = withUser
      setItems(withUser)
      persist(conversation, withUser)
      setStatus('generating')
      setNotice('')
      setSaveNotice('')
      const timeout = setTimeout(() => {
        if (id !== epoch.current) return
        clear()
        setNotice('Generation timed out. Start a new conversation.')
        setStatus('error')
      }, coachTurnTimeoutMs)
      const historyRepository = new CoachHistoryRepository(db)
      const last = items.at(-1)
      const previous = last?.kind === 'response' && last.response.kind === 'progression_review' ? last.response : undefined
      let usedGeneralSession = false
      const trackGeneralSession = (
        target: ReturnType<typeof boundedCoachSession>
      ): CoachRuntimeSession => {
        let lastPrompt: string | undefined
        return {
          ...target.session,
          appendUserMessage: async (text) => {
            lastPrompt = text
            await target.session.appendUserMessage(text)
          },
          generate: async (request) => {
            usedGeneralSession = true
            const result = await target.session.generate(request)
            if (result.kind === 'failure' && result.code === 'truncated' && lastPrompt && verified.general && current()) {
              const old = active.current
              active.current = null
              sessionSyncedCount.current = 0
              if (old) {
                const release = disposal.current.then(() => old.session.dispose())
                disposal.current = release.catch(() => {})
                await release.catch(() => {})
              }
              if (!current()) return result
              const reloaded = await loadGeneralModel(verified.general, controller.signal)
              if (reloaded.kind === 'failure') return result
              if (!current()) {
                await reloaded.session.dispose()
                return result
              }
              const fresh = boundedCoachSession(reloaded.session)
              active.current = fresh
              await fresh.session.appendSystemMessage(coachInstructions)
              await fresh.session.appendUserMessage(lastPrompt)
              return fresh.session.generate(request)
            }
            return result
          },
        }
      }
      const getGeneralSession = async () => {
        await sessionReset.current
        let target = active.current
        if (!current()) throw new Error('The coach request was interrupted.')
        if (!target) {
          if (!verified.general) throw new Error('The general Coach model is unavailable.')
          const loaded = await loadGeneralModel(verified.general, controller.signal)
          if (loaded.kind === 'failure') throw new Error(loaded.message)
          if (!current()) {
            await loaded.session.dispose()
            throw new Error('The coach request was interrupted.')
          }
          target = boundedCoachSession(loaded.session)
          active.current = target
          sessionSyncedCount.current = 0
          await target.session.appendSystemMessage(coachInstructions)
        }
        return trackGeneralSession(target)
      }
      const extract: CoachProgressionExtractor = async (prompt, request) => {
        if (!current())
          return { kind: 'failure', code: 'cancelled', message: 'The coach request was interrupted.' }
        if (!verified.progression)
          return { kind: 'failure', code: 'unavailable', message: 'Automatic progression prefill is unavailable.' }
        const general = active.current
        active.current = null
        sessionSyncedCount.current = 0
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
          signal: controller.signal,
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
      const priorCoachState = [...items]
        .reverse()
        .find((item): item is Extract<Item, { kind: 'response' }> => item.kind === 'response' && !!item.coachState)
        ?.coachState
      const previousStartingLoad =
        last?.kind === 'response' && last.response.kind === 'starting_load' ? last.response : undefined
      try {
        let result:
          | { kind: 'response'; response: CoachResponse; state?: CoachState; metrics?: unknown[] }
          | { kind: 'failure'; code: 'cancelled' | 'stale_profile' | 'runtime_error'; message: string }
          | undefined

        const emergency = checkAcuteSafety(message)
        if (emergency) {
          result = { kind: 'response', response: { version: 1, kind: 'cannot_fulfill', reason: emergency } }
        }
        if (!result && canReviewProgression) {
          const prog = await track(
            runProgressionReview({
              message,
              previous,
              extract,
              readHistory: (query) => historyRepository.readHistory(query),
              signal: controller.signal,
              now: new Date(),
            })
          )
          if (prog) {
            result = { kind: 'response', response: prog }
          } else if (progressionOnly) {
            result = {
              kind: 'response',
              response: {
                version: 1,
                kind: 'clarification',
                question:
                  'Ask to review progression for a specific lift, for example: "Review my progression for Barbell Bench Press".',
              },
            }
          }
        }
        if (!result) {
          const startingLoad = await track(
            runStartingLoad({
              message,
              previous: previousStartingLoad,
              readHistory: (query) => historyRepository.readHistory(query),
              now: new Date(),
            })
          )
          if (startingLoad) result = { kind: 'response', response: startingLoad }
        }
        const hasPendingAppend =
          priorCoachState?.draft?.kind === 'routine_draft' && !!priorCoachState.draft.appendTo
        const isReadOnlyLibraryQuery = /^(?:show|list|what is|which is)\b/i.test(message.trim())
        if (
          !result &&
          !isExpansionRequest(message, priorCoachState) &&
          (!hasPendingAppend || isReadOnlyLibraryQuery)
        ) {
          const lib = await track(
            runLibraryTurn({
              message,
              readLibrary: () => new CoachLibraryRepository(db).read(),
              previewLibraryEdit: previewCoachLibraryEdit,
              alive: current,
            })
          )
          if (lib) result = { kind: 'response', response: lib }
        }
        const shortcut = liveWorkoutIntent(message)
        if (!result && exercises && exercises.length && verified.general && (!choice || shortcut) && !hasPendingAppend) {
          const route: LiveRoute | null = shortcut
            ? { intent: shortcut, exercise: 0 }
            : await track(interpretLiveMessage(message, exercises, getGeneralSession, controller.signal))
          if (!current()) return
          const settings = useSettingsStore.getState()
          const answer = route && route.intent !== 'other' && useRunningWorkoutStore.getState().runningWorkout?.exercises !== exercises
            ? { text: 'Your workout changed while I was checking it. Ask again for an updated suggestion.', changes: undefined }
            : route && liveReply(route, exercises, settings.bodyWeightUnit, settings)
          if (answer) {
            changes = answer.changes
            result = {
              kind: 'response',
              response: {
                version: 1, kind: 'answer', limitations: [],
                blocks: [{ kind: 'text', text: answer.text, evidence: [] }],
              },
            }
          }
        }
        if (!result) {
          const { trainingPreferences, coachMemory } = useSettingsStore.getState()
          result = await track(
            runCoachV2Turn({
              message,
              state: priorCoachState,
              memory: { trainingPreferences, coachMemory },
              readLibrary: () => new CoachLibraryRepository(db).read(),
              history: items.slice(-6).map((item) =>
                item.kind === 'user'
                  ? { role: 'user' as const, text: item.text }
                  : {
                      role: 'coach' as const,
                      text:
                        item.response.kind === 'answer'
                          ? item.response.blocks.flatMap((b) => (b.kind === 'text' ? [b.text] : [])).join(' ')
                          : item.response.kind === 'clarification'
                            ? item.response.question
                            : item.response.kind === 'cannot_fulfill'
                              ? item.response.reason
                              : item.response.kind === 'workout_draft' || item.response.kind === 'routine_draft'
                                ? item.response.coachMessage ??
                                  (item.response.kind === 'workout_draft'
                                    ? item.response.workout.title
                                    : item.response.routine.title)
                                : 'Updated draft',
                    }
              ),
              brain: createLocalCoachBrain({
                getSession: getGeneralSession,
                signal: controller.signal,
                maxOutputTokens: coachMaxOutputTokens,
              }),
              readHistory: (query) => historyRepository.readHistory(query),
              signal: controller.signal,
              isCurrentProfile: () => isCurrentProfile(owner),
            })
          )
        }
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
          const nextCoachState: CoachState | undefined = result.state
          const reply: Item = {
            kind: 'response',
            response: result.response,
            reviewId: newReviewId(),
            request: message,
            ...(nextCoachState ? { coachState: nextCoachState } : {}),
            details: {
              metrics,
              names,
              evidence: new Map(),
            },
          }
          await writes.current
          if (!current()) return
          const latest = await conversationRepository.load(conversation)
          if (!latest || !current()) return
          const input = await conversationRepository.loadDraft(conversation)
          const offset = await conversationRepository.loadScrollOffset(conversation)
          if (!current()) return
          const next = [...latest, reply]
          if (conversationId.current === conversation) {
            itemsRef.current = next
            setItems(next)
            if (changes?.length && exercises) {
              setLivePreview({ reviewId: reply.reviewId, exercises, owner, changes })
            }
            if (usedGeneralSession) sessionSyncedCount.current = next.length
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
    [clear, conversationRepository, db, draft, items, status, track, persist, prepare, setActiveConversationId]
  )
  const cancel = useCallback(() => {
    clear()
    setNotice('Cancelled. Start a new conversation to continue.')
    setStatus('error')
  }, [clear])
  const resetOrPrepare = useCallback(() => {
    if (generatingConversation.current) return
    if (status === 'ready' && artifacts.current) {
      const currentSession = active.current
      sessionSyncedCount.current = 0
      if (!currentSession) return
      if (currentSession.session.reset) {
        const id = epoch.current
        const owner = scope.current
        const resetting = track(currentSession.session.reset()).catch(() => {
          if (id === epoch.current && isCurrentProfile(owner)) void prepare()
        })
        sessionReset.current = resetting
        return
      }
    }
    void prepare()
  }, [prepare, status, track])
  const newConversation = useCallback(() => {
    historyEpoch.current++
    flushCurrentConversation()
    setActiveConversationId(null)
    draftRef.current = ''
    itemsRef.current = []
    setScrollOffset(0)
    setItems([])
    setDraft('')
    setSaveNotice('')
    resetOrPrepare()
  }, [flushCurrentConversation, resetOrPrepare, setActiveConversationId])
  const openConversation = useCallback(
    async (id: string) => {
      flushCurrentConversation()
      const owner = scope.current
      const requestEpoch = epoch.current
      const historyRequest = ++historyEpoch.current
      try {
        await writes.current
        const loaded = await conversationRepository.load(id)
        const input = await conversationRepository.loadDraft(id)
        const offset = await conversationRepository.loadScrollOffset(id)
        if (
          !loaded ||
          requestEpoch !== epoch.current ||
          historyRequest !== historyEpoch.current ||
          !isCurrentProfile(owner)
        )
          return
        setActiveConversationId(id)
        offsets.current.set(id, offset)
        setScrollOffset(offset)
        itemsRef.current = loaded
        setItems(loaded)
        draftRef.current = input
        setDraft(input)
        setSaveNotice('')
        resetOrPrepare()
      } catch {
        if (isCurrentProfile(owner)) setNotice('Could not open conversation.')
      }
    },
    [conversationRepository, flushCurrentConversation, resetOrPrepare, setActiveConversationId]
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
          await conversationRepository.delete(id)
          await refreshHistory()
        })
      writes.current = deletion.catch(() => {
        if (isCurrentProfile(owner)) setNotice('Could not delete conversation.')
      })
      await track(writes.current)
    },
    [clear, conversationRepository, newConversation, prepare, refreshHistory, track]
  )
  const updateReview = useCallback(
    (reviewId: string, response: CoachResponse) => {
      if (!coachResponseSchema.safeParse(response).success) return
      const id = conversationId.current
      if (!id) return
      const next = items.map((item) => {
        if (item.kind !== 'response' || item.reviewId !== reviewId) return item
        if (item.saved && item.response.kind === 'routine_draft' && item.response.appendTo)
          return item
        return {
          ...item,
          response,
          saved: JSON.stringify(item.response) === JSON.stringify(response) && item.saved,
        }
      })
      itemsRef.current = next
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
      const isCurrentOwner = () =>
        reviewOwnerIsCurrent(
          owner,
          useAuthStore.getState().isProfileTransitioning ||
            useAuthStore.getState().isDeviceDataErasing
        )
      const targetConversation = conversationId.current
      if (!save || savingEpoch.current !== null || !isCurrentOwner()) return
      savingEpoch.current = saveEpoch
      setSaving(true)
      setSaveNotice('')
      try {
        const itemState = itemsRef.current.find(
          (item): item is Extract<Item, { kind: 'response' }> =>
            item.kind === 'response' && item.reviewId === reviewId
        )?.coachState
        const pending = track(save(review, reviewId, request, itemState))
        reviewSaves.current.add(pending)
        void pending.then(
          () => reviewSaves.current.delete(pending),
          () => reviewSaves.current.delete(pending)
        )
        await pending
        if (saveEpoch !== epoch.current || !isCurrentOwner()) return
        const keys = queryKeys.forOwner(owner.ownerId)
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: keys.workouts.all }),
          queryClient.invalidateQueries({ queryKey: keys.routines.all }),
        ])
        if (saveEpoch !== epoch.current || !isCurrentOwner()) return
        const markSaved = (list: Item[]) => {
          let changed = false
          const next = list.map((item) => {
            if (item.kind === 'response' && item.reviewId === reviewId) {
              changed = true
              if (item.coachState?.expansion || (item.response.kind === 'routine_draft' && item.response.appendTo)) {
                return {
                  ...item,
                  saved: true,
                  coachState: item.coachState
                    ? {
                        ...item.coachState,
                        expansion: undefined,
                        draft: undefined,
                        brief: { constraints: [], repeatAcrossDays: true },
                      }
                    : undefined,
                }
              }
              return { ...item, saved: true }
            }
            return item
          })
          return { changed, next }
        }
        if (targetConversation) {
          if (conversationId.current === targetConversation) {
            const { changed, next } = markSaved(itemsRef.current)
            if (changed) {
              itemsRef.current = next
              setItems(next)
              persist(targetConversation, next)
            }
          } else {
            const loaded = await track(conversationRepository.load(targetConversation))
            if (loaded && isCurrentOwner()) {
              const { changed, next } = markSaved(loaded)
              if (changed) persist(targetConversation, next)
            }
          }
        }
        return true
      } catch (error) {
        if (saveEpoch === epoch.current && isCurrentOwner())
          setSaveNotice(error instanceof Error ? error.message : 'Could not save the draft.')
      } finally {
        savingEpoch.current = null
        setSaving(false)
      }
    },
    [conversationRepository, db, queryClient, track, persist]
  )
  return {
    status,
    notice,
    retryDownload,
    progress,
    progressPhase,
    canReviewProgression,
    hasProgressionModel: !!progressionFiles,
    progressionOnly,
    modelDownloadGB: coachDownloadGB,
    items,
    draft,
    setDraft: (value: string) => {
      draftRef.current = value
      setDraft(value)
      if (!conversationId.current && value) setActiveConversationId(newReviewId())
      if (draftTimer.current) clearTimeout(draftTimer.current)
      const id = conversationId.current
      const owner = scope.current
      if (id)
        draftTimer.current = setTimeout(() => {
          draftTimer.current = null
          if (conversationId.current === id && isCurrentProfile(owner))
            persist(id, itemsRef.current, value)
        }, 300)
    },
    send,
    livePreview,
    cancel,
    prepare,
    newConversation,
    openConversation,
    deleteConversation,
    history,
    currentConversationId,
    scrollOffset,
    setScrollOffset: (offset: number) => {
      const id = conversationId.current
      if (!id || !Number.isFinite(offset)) return
      offsets.current.set(id, Math.max(0, offset))
      if (scrollTimer.current) clearTimeout(scrollTimer.current)
      const owner = scope.current
      scrollTimer.current = setTimeout(() => {
        scrollTimer.current = null
        if (conversationId.current === id && isCurrentProfile(owner))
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
