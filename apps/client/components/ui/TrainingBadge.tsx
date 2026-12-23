import { View } from 'react-native'
import { useCSSVariable } from 'uniwind'
import { Activity, BicepsFlexed, CalendarDays, Dumbbell, Repeat2, Weight } from './icons'
import { useCadenceColors } from './useCadenceColors'

const libraryIcons = [Dumbbell, Weight, BicepsFlexed, Activity]
const shapes = [
  'rounded-full bg-featured',
  'rounded-full rounded-br-[5px] bg-peach',
  'rounded-[12px] bg-secondary-container',
  'rounded-[12px] bg-raised',
]

export function TrainingBadge({
  index = 0,
  variant,
}: {
  index?: number
  variant?: 'cycle' | 'weekly'
}) {
  const colors = useCadenceColors()
  const onPeach = useCSSVariable('--color-on-peach')
  const peachColor = typeof onPeach === 'string' ? onPeach : '#873e1e'

  if (variant === 'cycle') {
    return (
      <View className="size-[34px] items-center justify-center rounded-[12px] bg-secondary-container">
        <Repeat2 size={18} color={colors.onSecondaryContainer} aria-hidden />
      </View>
    )
  }

  if (variant === 'weekly') {
    return (
      <View className="size-[34px] items-center justify-center rounded-full rounded-br-[5px] bg-peach">
        <CalendarDays size={18} color={peachColor} aria-hidden />
      </View>
    )
  }

  const slot = index % 4
  const Icon = libraryIcons[slot]
  const iconColor = [colors.onFeatured, peachColor, colors.onSecondaryContainer, colors.accent][
    slot
  ]

  return (
    <View className={`size-[34px] items-center justify-center ${shapes[slot]}`}>
      <Icon size={18} color={iconColor} aria-hidden />
    </View>
  )
}

export function ExerciseBadge({
  cardio,
  equipment,
}: {
  cardio: boolean
  equipment?: string | null
}) {
  const colors = useCadenceColors()
  const Icon = cardio
    ? Activity
    : equipment === 'BODY_ONLY'
      ? BicepsFlexed
      : equipment === 'DUMBBELL' || equipment === 'BARBELL'
        ? Dumbbell
        : Weight

  return (
    <View className="size-[34px] items-center justify-center rounded-[12px] bg-surface">
      <Icon size={18} color={colors.muted} aria-hidden />
    </View>
  )
}
