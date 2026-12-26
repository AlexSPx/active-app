import { Pressable, View } from 'react-native'
import { UiText } from './Controls'
import { Flame, ChevronDown, Check, Dumbbell, Repeat2 } from './icons'

const options = [
  {
    kind: 'working',
    label: 'Working set',
    hint: 'Standard weight and reps',
    Icon: Dumbbell,
    badge: 'rounded-full bg-featured',
  },
  {
    kind: 'warmup',
    label: 'Warm-up',
    hint: 'Prepare for your working sets',
    Icon: Flame,
    badge: 'rounded-full rounded-br-[5px] bg-[#ffdfca] dark:bg-[#543628]',
  },
  {
    kind: 'drop-set',
    label: 'Drop set',
    hint: 'Start heavy, then reduce the load',
    Icon: ChevronDown,
    badge: 'rounded-[12px] bg-secondary-container',
  },
  {
    kind: 'amrap',
    label: 'AMRAP',
    hint: 'Log as many reps as possible',
    Icon: Repeat2,
    badge: 'rounded-[12px] bg-raised',
  },
] as const

type SetKind = (typeof options)[number]['kind']

export function SetTypeOptions({
  selected,
  actions,
}: {
  selected?: SetKind
  actions: Partial<Record<SetKind, () => void>>
}) {
  return (
    <View>
      {options.map(({ kind, label, hint, Icon, badge }) => {
        const onPress = actions[kind]
        if (!onPress) return null
        return (
          <Pressable
            key={kind}
            accessibilityRole="button"
            accessibilityLabel={label}
            accessibilityHint={hint}
            accessibilityState={{ selected: selected === kind }}
            onPress={onPress}
            className="min-h-[60px] flex-row items-center gap-field border-b border-divider py-compact active:bg-raised"
          >
            <View className={`size-[34px] items-center justify-center ${badge}`}>
              <Icon size={18} aria-hidden />
            </View>
            <View className="min-w-0 flex-1">
              <UiText textRole="bodyEmphasis">{label}</UiText>
              <UiText textRole="caption">{hint}</UiText>
            </View>
            {selected === kind && <Check size={18} aria-hidden />}
          </Pressable>
        )
      })}
    </View>
  )
}
