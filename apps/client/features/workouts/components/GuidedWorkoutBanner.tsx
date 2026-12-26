import { useState } from 'react'
import { Keyboard, Pressable, Text, View } from 'react-native'
import { CadenceOverlay } from '../../../components/ui/CadenceOverlay'
import { ChevronRight } from '../../../components/ui/icons'
import type { WorkoutBannerId } from '../../../types/workoutBanner'
import { bannerColors, WorkoutBannerArt } from './WorkoutBannerArt'
import { WorkoutBannerPicker } from './WorkoutBannerPicker'

const label = { plates: 'Plates', kettlebell: 'Kettlebell', none: 'None' }

export function GuidedWorkoutBanner({
  value,
  onChange,
  disabled = false,
}: {
  value: WorkoutBannerId
  onChange: (choice: WorkoutBannerId) => void
  disabled?: boolean
}) {
  const [open, setOpen] = useState(false)
  const palette = value === 'none' ? undefined : bannerColors(value)
  return (
    <>
      <Pressable
        className="min-h-[62px] flex-row items-center justify-between gap-field overflow-hidden rounded-[20px] bg-surface px-field py-compact focus:border-2 focus:border-accent active:opacity-80"
        style={palette ? { backgroundColor: palette.paper } : undefined}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={`Workout banner, ${label[value]}`}
        onPress={() => {
          Keyboard.dismiss()
          setOpen(true)
        }}
      >
        <View className="min-w-0 flex-1">
          <Text
            className="font-dm-semibold text-body text-foreground"
            style={palette ? { color: palette.ink } : undefined}
          >
            Workout banner
          </Text>
          <Text
            className="font-dm-regular text-meta text-muted"
            style={palette ? { color: palette.muted } : undefined}
          >
            {label[value]}
          </Text>
        </View>
        {!!palette && (
          <View className="absolute right-10 h-[76px] w-[79px]" aria-hidden>
            <WorkoutBannerArt banner={value} thumbnail />
          </View>
        )}
        <ChevronRight className="text-foreground" size={19} color={palette?.ink} aria-hidden />
      </Pressable>
      <CadenceOverlay open={open} onOpenChange={setOpen} title="Workout banner">
        <WorkoutBannerPicker
          value={value}
          onChange={(choice) => {
            onChange(choice)
            setOpen(false)
          }}
          disabled={false}
          hideHeading
        />
      </CadenceOverlay>
    </>
  )
}
