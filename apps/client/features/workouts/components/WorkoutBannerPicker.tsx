import { Pressable, View } from 'react-native'
import { UiText } from '../../../components/ui/Controls'
import { Check } from '../../../components/ui/icons'
import { useCadenceColors } from '../../../components/ui/useCadenceColors'
import { workoutBannerIds, type WorkoutBannerId } from '../../../types/workoutBanner'
import { bannerColors, WorkoutBannerArt } from './WorkoutBannerArt'

const names = { plates: 'Plates', kettlebell: 'Kettlebell', none: 'None' }

export function WorkoutBannerPicker({
  value,
  onChange,
  disabled,
  hideHeading = false,
}: {
  value: WorkoutBannerId
  onChange: (choice: WorkoutBannerId) => void
  disabled: boolean
  hideHeading?: boolean
}) {
  const colors = useCadenceColors()
  return (
    <View className="gap-compact">
      {!hideHeading && (
        <View className="flex-row flex-wrap items-center justify-between gap-compact">
          <UiText textRole="bodyEmphasis">Workout banner</UiText>
          <UiText textRole="caption">On this device</UiText>
        </View>
      )}
      <View
        className="flex-row gap-2"
        accessibilityRole="radiogroup"
        accessibilityLabel="Workout banner"
      >
        {workoutBannerIds.map((banner) => {
          const selected = banner === value
          return (
            <Pressable
              key={banner}
              accessibilityRole="radio"
              aria-checked={selected}
              accessibilityLabel={banner === 'none' ? 'No banner' : names[banner] + ' banner'}
              accessibilityState={{ checked: selected, disabled }}
              onPress={() => onChange(banner)}
              disabled={disabled}
              className={`min-w-0 flex-1 items-center gap-compact rounded-control border-2 p-compact active:opacity-70 ${selected ? 'border-accent bg-surface' : 'border-transparent'}`}
            >
              <View
                className="h-14 w-full items-center justify-center overflow-hidden rounded-[9px]"
                style={{
                  backgroundColor: banner === 'none' ? colors.divider : bannerColors(banner).paper,
                }}
              >
                {banner === 'none' ? (
                  <View className="h-0.5 w-4 rounded-full bg-muted" />
                ) : (
                  <WorkoutBannerArt banner={banner} thumbnail />
                )}
                {selected && (
                  <View className="absolute right-1 top-1 size-5 items-center justify-center rounded-full bg-accent">
                    <Check size={14} strokeWidth={3} color={colors.onAccent} aria-hidden />
                  </View>
                )}
              </View>
              <UiText textRole={selected ? 'captionEmphasis' : 'caption'} className="text-center">
                {names[banner]}
              </UiText>
            </Pressable>
          )
        })}
      </View>
      {hideHeading && <UiText textRole="caption">Saved on this device.</UiText>}
    </View>
  )
}
