import { useEffect, useRef, useState } from 'react'
import { View, type TextInputInstance, type TextInputProps } from 'react-native'
import { TextField } from './Controls'

function SetValueInput({
  completed,
  isNext,
  inputRef,
  ...props
}: TextInputProps & { inputRef?: React.Ref<TextInputInstance> } & {
  completed: boolean
  isNext: boolean
}) {
  return (
    <View className="min-w-0 flex-1 items-center justify-center">
      <View
        pointerEvents="none"
        className={`absolute h-[39px] w-full rounded-[10px] border ${completed ? 'bg-session-complete border-session-complete-outline' : 'bg-field border-outline'}`}
      />
      <TextField
        ref={inputRef}
        {...props}
        appearance="compactSet"
        tone={completed ? 'session-complete' : 'default'}
      />
    </View>
  )
}

type StrengthField = 'weight' | 'reps' | 'rir'

type StrengthTargetInputProps = {
  index: number
  inputRef?: React.Ref<TextInputInstance>
  accessibilityLabel?: string
  weightUnit?: 'kg' | 'lb'
  field: StrengthField
  value: number | null | undefined
  onChange: (value: number | null) => void
  onFocus?: () => void
  onBlur?: () => void
} & (
  | { mode: 'editor'; completed?: never; isNext?: never }
  | { mode: 'session'; completed: boolean; isNext: boolean }
)

function strengthLabel(field: StrengthField, index: number) {
  const labels = { weight: 'weight in kilograms', reps: 'reps', rir: 'reps in reserve' }
  return `Set ${index + 1} ${labels[field]}`
}

function strengthInputValue(value: number | null | undefined) {
  return value == null ? '' : String(value)
}

export function StrengthTargetInput({
  index,
  field,
  inputRef,
  weightUnit = 'kg',
  accessibilityLabel = strengthLabel(field, index),
  value,
  mode,
  completed = false,
  isNext = false,
  onChange,
  onFocus,
  onBlur,
}: StrengthTargetInputProps) {
  const [text, setText] = useState(() => strengthInputValue(value))
  const [isFocused, setIsFocused] = useState(false)
  const lastReportedValue = useRef<number | null>(value ?? null)

  useEffect(() => {
    const currentValue = value ?? null
    if (currentValue !== lastReportedValue.current) {
      setText(strengthInputValue(value))
      lastReportedValue.current = currentValue
    }
  }, [value])

  return (
    <SetValueInput
      inputRef={inputRef}
      completed={completed}
      isNext={isNext}
      accessibilityLabel={accessibilityLabel}
      keyboardType={field === 'weight' ? 'decimal-pad' : 'number-pad'}
      placeholder={
        isFocused
          ? ''
          : mode === 'session'
            ? '–'
            : { weight: weightUnit, reps: 'reps', rir: 'RIR' }[field]
      }
      onFocus={() => {
        setIsFocused(true)
        onFocus?.()
      }}
      onBlur={() => {
        setIsFocused(false)
        onBlur?.()
      }}
      value={text}
      onChangeText={(next) => {
        setText(next)
        const normalized = next.trim().replace(',', '.')
        if (field === 'rir') {
          if (
            normalized !== '' &&
            (!/^\d+$/.test(normalized) || !Number.isSafeInteger(Number(normalized)))
          ) {
            setText(strengthInputValue(value))
            return
          }
          const rir = normalized === '' ? null : Number(normalized)
          lastReportedValue.current = rir
          onChange(rir)
          return
        }
        const parsed =
          normalized &&
          (mode === 'session' && field === 'reps'
            ? Number.isFinite(Number.parseInt(normalized, 10))
            : Number.isFinite(Number(normalized)))
            ? mode === 'session' && field === 'reps'
              ? Number.parseInt(normalized, 10)
              : Number(normalized)
            : null
        lastReportedValue.current = parsed
        onChange(parsed)
      }}
    />
  )
}

type DurationTargetInputProps = {
  index: number
  inputRef?: React.Ref<TextInputInstance>
  accessibilityLabel?: string
} & (
  | {
      mode: 'editor'
      seconds: number | null | undefined
      onChange: (seconds: number | null) => void
    }
  | {
      mode: 'session'
      seconds: number
      completed: boolean
      isNext: boolean
      onChange: (seconds: number) => void
    }
)

function digitsToSeconds(raw: string) {
  const digits = raw.replace(/\D/g, '')
  if (!digits) return 0
  const padded = digits.padStart(3, '0')
  const minutes = Number(padded.slice(0, -2)) || 0
  return minutes * 60 + Number(padded.slice(-2))
}

function formatDigits(raw: string) {
  const digits = raw.replace(/\D/g, '')
  if (!digits) return '0:00'
  const padded = digits.padStart(3, '0')
  const minutes = Number(padded.slice(0, -2)) || 0
  return `${minutes}:${padded.slice(-2)}`
}

function secondsToDigits(seconds: number) {
  if (seconds <= 0) return ''
  return `${Math.floor(seconds / 60)}${String(seconds % 60).padStart(2, '0')}`
}

export function DurationTargetInput(props: DurationTargetInputProps) {
  const { index } = props
  const [digits, setDigits] = useState(() => secondsToDigits(props.seconds ?? 0))
  const lastReportedSeconds = useRef<number | null>(props.seconds ?? null)
  const seconds = props.seconds

  useEffect(() => {
    const currentSeconds = seconds ?? null
    if (currentSeconds !== lastReportedSeconds.current) {
      setDigits(secondsToDigits(seconds ?? 0))
      lastReportedSeconds.current = currentSeconds
    }
  }, [seconds])

  const completed = props.mode === 'session' && props.completed
  return (
    <SetValueInput
      completed={completed}
      inputRef={props.inputRef}
      isNext={props.mode === 'session' && props.isNext}
      accessibilityLabel={
        props.accessibilityLabel ?? `Interval ${index + 1} duration in minutes and seconds`
      }
      keyboardType="number-pad"
      placeholder="0:00"
      value={formatDigits(digits)}
      onChangeText={(next) => {
        const nextDigits = next.replace(/\D/g, '')
        setDigits(nextDigits)
        const nextSeconds = digitsToSeconds(nextDigits)
        lastReportedSeconds.current = nextSeconds
        props.onChange(nextSeconds)
      }}
      onKeyPress={(event) => {
        if (event.nativeEvent.key === 'Backspace') {
          setDigits((current) => current.slice(0, -1))
        }
      }}
      onBlur={() => {
        const nextSeconds = digitsToSeconds(digits)
        if (lastReportedSeconds.current !== nextSeconds) {
          lastReportedSeconds.current = nextSeconds
          props.onChange(nextSeconds)
        }
      }}
    />
  )
}
