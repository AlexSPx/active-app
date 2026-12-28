import { useEffect, useState } from 'react'
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { X } from 'lucide-react-native'
import { Button } from '../../../components/ui/Controls'
import {
  COACH_REPORT_LIMITS,
  COACH_REPORT_REASONS,
  type CoachReportDraft,
  type CoachReportReason,
} from '../../../../../coach/src/reporting'
import type {
  CoachReportSubmissionInput,
  CoachReportSubmissionOutcome,
} from '../hooks/useCoachReports'

export interface CoachReportModalColors {
  canvas: string
  ink: string
  quiet: string
  surface: string
  line: string
  plum: string
  onPlum: string
}

export function CoachReportModal({
  visible,
  initialExcerpt,
  conversationExcerpt,
  draft,
  submitting,
  colors: c,
  onClose,
  onSubmit,
  onSaveDraft,
  onDeleteDraft,
}: {
  visible: boolean
  initialExcerpt: string
  conversationExcerpt?: string
  draft: CoachReportDraft | null
  submitting: boolean
  colors: CoachReportModalColors
  onClose: () => void
  onSubmit: (input: CoachReportSubmissionInput) => Promise<CoachReportSubmissionOutcome>
  onSaveDraft: (input: CoachReportSubmissionInput) => Promise<void>
  onDeleteDraft?: (draftId: string) => Promise<void>
}) {
  const insets = useSafeAreaInsets()
  const [reason, setReason] = useState<CoachReportReason>('inaccurate')
  const [note, setNote] = useState('')
  const [includeResponse, setIncludeResponse] = useState(true)
  const [includeConversation, setIncludeConversation] = useState(false)
  const [excerpt, setExcerpt] = useState('')
  const [feedback, setFeedback] = useState('')
  const canIncludeConversation = Boolean(!draft && conversationExcerpt)

  useEffect(() => {
    if (!visible) return
    setFeedback('')
    setIncludeConversation(false)
    if (draft) {
      setReason(draft.payload.reason)
      setNote(draft.payload.note)
      setIncludeResponse(Boolean(draft.payload.responseExcerpt))
      setExcerpt(draft.payload.responseExcerpt)
    } else {
      setReason('inaccurate')
      setNote('')
      setIncludeResponse(Boolean(initialExcerpt))
      setExcerpt(initialExcerpt)
    }
  }, [visible, draft, initialExcerpt])

  const handleToggleConversation = (next: boolean) => {
    setIncludeConversation(next)
    setExcerpt(next ? (conversationExcerpt ?? initialExcerpt) : initialExcerpt)
  }

  const currentInput = (): CoachReportSubmissionInput => ({
    draftId: draft?.id,
    createdAt: draft?.createdAt,
    reason,
    note,
    responseExcerpt: excerpt,
    includeResponse,
  })

  const handleSend = async () => {
    setFeedback('')
    const outcome = await onSubmit(currentInput())
    if (outcome.ok || outcome.savedDraft) {
      onClose()
      return
    }
    setFeedback(outcome.message)
  }

  const handleSaveDraft = async () => {
    await onSaveDraft(currentInput())
    onClose()
  }

  const handleDeleteDraft = async () => {
    if (!draft || !onDeleteDraft) return
    await onDeleteDraft(draft.id)
    onClose()
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: '#00000066' }}>
        <KeyboardAvoidingView
          style={{
            maxHeight: '92%',
            backgroundColor: c.canvas,
            borderTopLeftRadius: 24,
            borderTopRightRadius: 24,
            overflow: 'hidden',
          }}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View
            style={{
              paddingHorizontal: 20,
              paddingTop: 16,
              paddingBottom: 12,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              borderBottomWidth: 1,
              borderColor: c.line,
            }}
          >
            <Text
              accessibilityRole="header"
              style={{ flex: 1, color: c.ink, fontSize: 20, fontFamily: 'DM Sans Semibold' }}
            >
              {draft ? 'Review report draft' : 'Report Coach response'}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close report dialog"
              onPress={onClose}
              style={{
                minWidth: 44,
                minHeight: 44,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <X color={c.ink} size={20} />
            </Pressable>
          </View>

          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{
              paddingHorizontal: 20,
              paddingTop: 16,
              paddingBottom: Math.max(insets.bottom, 16) + 8,
              gap: 16,
            }}
          >
            <View style={{ gap: 8 }}>
              <Text style={{ color: c.ink, fontSize: 14, fontFamily: 'DM Sans Semibold' }}>
                What’s the issue?
              </Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {COACH_REPORT_REASONS.map((option) => {
                  const selected = reason === option.id
                  return (
                    <Pressable
                      key={option.id}
                      accessibilityRole="radio"
                      accessibilityState={{ selected }}
                      onPress={() => setReason(option.id)}
                      style={{
                        minHeight: 40,
                        justifyContent: 'center',
                        paddingHorizontal: 14,
                        paddingVertical: 8,
                        borderRadius: 20,
                        borderWidth: 1,
                        borderColor: selected ? c.plum : c.line,
                        backgroundColor: selected ? c.plum : c.surface,
                      }}
                    >
                      <Text
                        style={{
                          color: selected ? c.onPlum : c.ink,
                          fontSize: 13,
                          fontFamily: 'DM Sans Semibold',
                        }}
                      >
                        {option.label}
                      </Text>
                    </Pressable>
                  )
                })}
              </View>
            </View>

            <View style={{ gap: 6 }}>
              <Text style={{ color: c.ink, fontSize: 14, fontFamily: 'DM Sans Semibold' }}>
                Additional details (optional)
              </Text>
              <TextInput
                accessibilityLabel="Additional details"
                multiline
                value={note}
                onChangeText={setNote}
                maxLength={COACH_REPORT_LIMITS.note}
                placeholder="Describe what was wrong or unsafe…"
                placeholderTextColor={c.quiet}
                cursorColor={c.plum}
                style={{
                  minHeight: 76,
                  maxHeight: 140,
                  textAlignVertical: 'top',
                  color: c.ink,
                  backgroundColor: c.surface,
                  borderColor: c.line,
                  borderWidth: 1,
                  borderRadius: 14,
                  padding: 12,
                  fontFamily: 'DM Sans',
                  fontSize: 14,
                  lineHeight: 20,
                }}
              />
            </View>

            <View style={{ gap: 8 }}>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                }}
              >
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={{ color: c.ink, fontSize: 14, fontFamily: 'DM Sans Semibold' }}>
                    Include Coach reply
                  </Text>
                  <Text style={{ color: c.quiet, fontSize: 12, fontFamily: 'DM Sans' }}>
                    You can edit or remove any sensitive details before sending.
                  </Text>
                </View>
                <Switch
                  accessibilityLabel="Include Coach reply"
                  value={includeResponse}
                  onValueChange={setIncludeResponse}
                  trackColor={{ false: c.line, true: c.plum }}
                />
              </View>

              {includeResponse && canIncludeConversation && (
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    paddingTop: 4,
                  }}
                >
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={{ color: c.ink, fontSize: 14, fontFamily: 'DM Sans Semibold' }}>
                      Include full conversation
                    </Text>
                    <Text style={{ color: c.quiet, fontSize: 12, fontFamily: 'DM Sans' }}>
                      Opt in to include your prompts and earlier messages from this chat.
                    </Text>
                  </View>
                  <Switch
                    accessibilityLabel="Include full conversation"
                    value={includeConversation}
                    onValueChange={handleToggleConversation}
                    trackColor={{ false: c.line, true: c.plum }}
                  />
                </View>
              )}

              {includeResponse && (
                <TextInput
                  accessibilityLabel={
                    includeConversation ? 'Conversation transcript' : 'Coach reply excerpt'
                  }
                  multiline
                  value={excerpt}
                  onChangeText={setExcerpt}
                  maxLength={COACH_REPORT_LIMITS.responseExcerpt}
                  placeholder={
                    includeConversation ? 'Conversation transcript' : 'Coach reply excerpt'
                  }
                  placeholderTextColor={c.quiet}
                  cursorColor={c.plum}
                  style={{
                    minHeight: 96,
                    maxHeight: 180,
                    textAlignVertical: 'top',
                    color: c.ink,
                    backgroundColor: c.surface,
                    borderColor: c.line,
                    borderWidth: 1,
                    borderRadius: 14,
                    padding: 12,
                    fontFamily: 'DM Sans',
                    fontSize: 13,
                    lineHeight: 19,
                  }}
                />
              )}
            </View>

            <Text style={{ color: c.quiet, fontSize: 12, lineHeight: 17, fontFamily: 'DM Sans' }}>
              {includeResponse && includeConversation
                ? 'Only your selected reason, optional note, the conversation excerpt above, and Coach model/app version are sent. Your workout library and other chats are not included. If you are offline, the report is saved as a local draft until you send it.'
                : 'Only your selected reason, optional note, included reply text, and Coach model/app version are sent. Your prompts and workout history are not included. If you are offline, the report is saved as a local draft until you send it.'}
            </Text>

            {!!feedback && (
              <Text
                accessibilityLiveRegion="polite"
                style={{ color: c.ink, fontSize: 13, fontFamily: 'DM Sans' }}
              >
                {feedback}
              </Text>
            )}

            <View style={{ gap: 10 }}>
              <Button disabled={submitting} onPress={() => void handleSend()}>
                {submitting ? 'Sending…' : 'Send report'}
              </Button>
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Button
                    variant="secondary"
                    disabled={submitting}
                    onPress={() => void handleSaveDraft()}
                  >
                    Save draft
                  </Button>
                </View>
                {draft && onDeleteDraft && (
                  <View style={{ flex: 1 }}>
                    <Button
                      variant="ghost"
                      disabled={submitting}
                      onPress={() => void handleDeleteDraft()}
                    >
                      Delete draft
                    </Button>
                  </View>
                )}
              </View>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  )
}
