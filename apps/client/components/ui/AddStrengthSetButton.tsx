import { useState } from 'react'
import { Keyboard, Pressable, ScrollView, View } from 'react-native'
import { CadenceOverlay } from './CadenceOverlay'
import { UiText } from './Controls'
import { ChevronDown } from './icons'
import { SetTypeOptions } from './SetTypeOptions'

export function AddStrengthSetButton({
  exerciseName,
  onAddSet,
  onAddAmrapSet,
  onAddDropSet,
}: {
  exerciseName: string
  compact?: boolean
  onAddSet: (setType?: 'warmup') => void
  onAddAmrapSet?: () => void
  onAddDropSet?: () => void
}) {
  const [open, setOpen] = useState(false)
  const choose = (action: () => void) => () => {
    setOpen(false)
    action()
  }
  return (
    <View className="w-full flex-row items-center gap-[2px]">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Add set to ${exerciseName}`}
        onPress={() => onAddSet()}
        className="min-h-[48px] flex-1 justify-center"
      >
        <View className="min-h-9 items-center justify-center rounded-l-full rounded-r-md bg-raised px-4">
          <UiText textRole="captionEmphasis">+ Add set</UiText>
        </View>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Choose set type for ${exerciseName}`}
        accessibilityState={{ expanded: open }}
        className="size-[48px] justify-center"
        onPress={() => {
          Keyboard.dismiss()
          setOpen(true)
        }}
      >
        <View className="h-9 items-center justify-center rounded-l-md rounded-r-full bg-raised">
          <ChevronDown size={18} aria-hidden />
        </View>
      </Pressable>
      {open && (
        <CadenceOverlay title="Add set" open onOpenChange={setOpen}>
          <ScrollView>
            <SetTypeOptions
              actions={{
                working: choose(() => onAddSet()),
                warmup: choose(() => onAddSet('warmup')),
                'drop-set': onAddDropSet && choose(onAddDropSet),
                amrap: onAddAmrapSet && choose(onAddAmrapSet),
              }}
            />
          </ScrollView>
        </CadenceOverlay>
      )}
    </View>
  )
}
