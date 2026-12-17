import { useCallback, useState, type ReactNode } from 'react'
import {
  BackHandler,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  View,
} from 'react-native'
import { useFocusEffect } from 'expo-router'
import { Button, TextField, UiText } from './Controls'
import { CadenceOverlay } from './CadenceOverlay'
import { ChevronLeft, ChevronRight, Plus } from './icons'
import { useCadenceColors } from './useCadenceColors'

export function useGuidedCreation(enabled: boolean, busy: boolean) {
  const [step, setStep] = useState<1 | 2>(1)
  const [attempted, setAttempted] = useState(false)
  const change = useCallback((next: 1 | 2) => {
    Keyboard.dismiss()
    setAttempted(false)
    setStep(next)
  }, [])
  useFocusEffect(
    useCallback(() => {
      if (!enabled || step !== 2) return
      const listener = BackHandler.addEventListener('hardwareBackPress', () => {
        if (!busy) change(1)
        return true
      })
      return () => listener.remove()
    }, [enabled, step, busy, change])
  )
  return { step, attempted, setAttempted, change }
}

export function GuidedDetailsBack({
  onPress,
  disabled,
}: {
  onPress: () => void
  disabled?: boolean
}) {
  const colors = useCadenceColors()
  return (
    <Button
      variant="ghost"
      density="compact"
      className="-ml-2 flex-row justify-start gap-compact"
      accessibilityLabel="Back to Details"
      onPress={onPress}
      disabled={disabled}
    >
      <ChevronLeft size={20} color={colors.accent} aria-hidden />
      <UiText textRole="captionEmphasis" className="text-[14px]">
        Details
      </UiText>
    </Button>
  )
}

interface GuidedCreationFrameProps {
  step: 1 | 2
  stepLabel: string
  title: string
  action: string
  onAction: () => void
  children: ReactNode
  issue?: string | null
  saving?: boolean
  disabled?: boolean
  keyboardOffset?: number
}

export function GuidedCreationFrame({
  step,
  stepLabel,
  title,
  action,
  onAction,
  children,
  issue,
  saving,
  disabled,
  keyboardOffset,
}: GuidedCreationFrameProps) {
  return (
    <KeyboardAvoidingView
      className="flex-1 bg-background"
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={keyboardOffset}
    >
      <ScrollView
        key={step}
        className="flex-1"
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
      >
        <View className="w-full max-w-3xl self-center gap-[10px] px-card pb-section pt-[18px]">
          <View className="gap-[8px]">
            <View className="flex-row items-center justify-between gap-field">
              <UiText
                textRole="captionEmphasis"
                className="flex-1 uppercase tracking-[1.4px]"
                accessibilityLiveRegion="polite"
              >
                {step} of 2 · {stepLabel}
              </UiText>
              <View className="flex-row gap-compact" aria-hidden>
                <View className="h-1 w-[17px] rounded-full bg-accent" />
                <View
                  className={`h-1 w-[17px] rounded-full ${step === 2 ? 'bg-accent' : 'bg-divider'}`}
                />
              </View>
            </View>
            <UiText textRole="heroHeading" accessibilityRole="header">
              {title}
            </UiText>
          </View>
          {children}
        </View>
      </ScrollView>
      <View className="border-t border-divider bg-background px-card pb-[14px] pt-[10px]">
        <View className="w-full max-w-3xl self-center gap-compact">
          {!!issue && (
            <UiText
              textRole="captionDestructive"
              accessibilityRole="alert"
              accessibilityLiveRegion="polite"
            >
              {issue}
            </UiText>
          )}
          <Button
            shape="pill"
            className="min-h-[50px]"
            onPress={onAction}
            disabled={disabled}
            loading={saving}
          >
            {saving ? 'Saving…' : action}
          </Button>
        </View>
      </View>
    </KeyboardAvoidingView>
  )
}

export function GuidedNotes({
  value,
  onChange,
  limit,
  label,
}: {
  value: string
  onChange: (notes: string) => void
  limit: number
  label: string
}) {
  const [draft, setDraft] = useState(value)
  const [open, setOpen] = useState(false)
  const colors = useCadenceColors()
  return (
    <>
      <Button
        variant="ghost"
        className="min-h-action flex-row justify-between gap-compact"
        onPress={() => {
          setDraft(value)
          Keyboard.dismiss()
          setOpen(true)
        }}
        accessibilityLabel={value ? 'Edit notes' : 'Add notes'}
      >
        <View className="min-w-0 flex-1 flex-row items-center gap-compact">
          {!value && <Plus size={16} color={colors.accent} aria-hidden />}
          <UiText textRole="captionEmphasis">{value ? 'Edit notes' : 'Add notes'}</UiText>
        </View>
        <ChevronRight size={18} color={colors.accent} aria-hidden />
      </Button>
      <CadenceOverlay open={open} onOpenChange={setOpen} title="Notes">
        <View className="gap-field">
          <TextField
            className="min-h-24 py-field"
            accessibilityLabel={label}
            placeholder="Optional"
            value={draft}
            onChangeText={setDraft}
            maxLength={limit}
            multiline
            textAlignVertical="top"
          />
          <Button
            shape="pill"
            onPress={() => {
              Keyboard.dismiss()
              onChange(draft)
              setOpen(false)
            }}
          >
            Done
          </Button>
        </View>
      </CadenceOverlay>
    </>
  )
}
