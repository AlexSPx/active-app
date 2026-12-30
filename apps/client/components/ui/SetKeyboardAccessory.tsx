export type SetKeyboardAccessoryProps = {
  id: string
  field: 'kg' | 'lb' | 'reps' | 'rir' | 'duration'
  value: number
  focused: boolean
  onChange: (value: number) => void
}

export function SetKeyboardAccessory(_props: SetKeyboardAccessoryProps) {
  return null
}
