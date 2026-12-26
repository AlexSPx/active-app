import { Pressable, View } from 'react-native'
import { Check } from '../ui/icons'
import { UiText } from '../ui/Controls'
import { useCadenceColors } from '../ui/useCadenceColors'
import {
  places,
  equipment,
  type TrainingPreferences,
} from '../../features/settings/trainingPreferences'

export function ChoiceChips<T extends string>({
  options,
  selected,
  pick,
  compact = false,
}: {
  compact?: boolean
  options: readonly T[]
  selected: T[] | T | null
  pick: (value: T) => void
}) {
  const colors = useCadenceColors()
  return (
    <View className={compact ? 'flex-row flex-wrap gap-1' : 'flex-row flex-wrap gap-2'}>
      {options.map((value) => {
        const active = Array.isArray(selected) ? selected.includes(value) : selected === value
        return (
          <Pressable
            key={value}
            accessibilityLabel={value}
            accessibilityRole={Array.isArray(selected) ? 'checkbox' : 'radio'}
            accessibilityState={{ checked: active }}
            onPress={() => pick(value)}
            className={`min-h-touch flex-row items-center rounded-control border ${compact ? 'min-w-[44px] justify-center gap-1 px-2' : 'gap-compact px-field'} active:opacity-70 ${active ? 'border-accent bg-featured' : 'border-divider bg-background'}`}
          >
            {active && <Check size={compact ? 14 : 18} color={colors.featuredMuted} aria-hidden />}
            <UiText
              className={compact ? 'text-[12px]' : undefined}
              textRole={active ? 'featuredBody' : 'bodyEmphasis'}
            >
              {value}
            </UiText>
          </Pressable>
        )
      })}
    </View>
  )
}

export function TrainingLocationFields({
  value,
  onChange,
}: {
  value: TrainingPreferences
  onChange: (next: TrainingPreferences) => void
}) {
  return (
    <>
      <UiText textRole="bodyMuted">
        Choose your usual training spot and the equipment you have access to.
      </UiText>
      <ChoiceChips
        options={places}
        selected={value.place}
        pick={(place) => onChange({ ...value, place: value.place === place ? null : place })}
      />
      <UiText textRole="bodyEmphasis" className="mt-field">
        Available equipment
      </UiText>
      <ChoiceChips
        options={equipment}
        selected={value.equipment}
        pick={(item) =>
          onChange({
            ...value,
            equipment: value.equipment.includes(item)
              ? value.equipment.filter((v) => v !== item)
              : [...value.equipment, item],
          })
        }
      />
    </>
  )
}
