import type { ReactNode } from 'react'
import { Pressable, View } from 'react-native'
import { UiText } from './Controls'
import { Dumbbell, Timer } from './icons'
import { useCadenceColors } from './useCadenceColors'

type ExerciseCardProps = {
  title: string
  summary: string
  children?: ReactNode
  actions?: ReactNode
  kind?: 'strength' | 'cardio'
  variant: 'builder' | 'logger'
  expanded?: boolean
  onToggle?: () => void
  onRemove?: () => void
  wrapHeader?: (header: ReactNode) => ReactNode
}

/** Shared exercise chrome. Draft targets and live logging controls belong to the callers. */
export function WorkoutExerciseCard({
  title,
  summary,
  children,
  actions,
  kind = 'strength',
  variant,
  expanded,
  onToggle,
  onRemove,
  wrapHeader,
}: ExerciseCardProps) {
  const builder = variant === 'builder'
  const { accent } = useCadenceColors()
  const Glyph = kind === 'cardio' ? Timer : Dumbbell
  const headerContent = (
    <>
      <View
        className="size-[38px] shrink-0 items-center justify-center rounded-[13px] bg-raised"
        aria-hidden
      >
        <Glyph size={17} color={accent} aria-hidden />
      </View>
      <View className="min-w-0 flex-1 gap-[2px]">
        <UiText accessibilityRole={onToggle ? undefined : 'header'} textRole="bodyEmphasis">
          {title}
        </UiText>
        <UiText textRole="caption">{summary}</UiText>
      </View>
    </>
  )
  const headerLayout = 'min-h-[52px] min-w-0 flex-1 flex-row items-center gap-[9px] px-compact'
  const header = (
    <View
      testID={builder ? 'draft-exercise-card-header' : 'logger-exercise-card-header'}
      className={
        'min-h-touch min-w-0 flex-row items-center gap-compact px-2 ' +
        (builder ? 'bg-surface' : '')
      }
    >
      {onToggle ? (
        <Pressable
          className={headerLayout + ' rounded-control focus:bg-raised active:bg-raised'}
          onPress={onToggle}
          accessibilityRole="button"
          accessibilityLabel={title + (expanded ? ', hide sets' : ', edit sets')}
          accessibilityState={{ expanded }}
          accessibilityHint={
            onRemove ? 'Swipe this header left or use the Remove exercise action.' : undefined
          }
          accessibilityActions={
            onRemove ? [{ name: 'delete', label: 'Remove exercise' }] : undefined
          }
          onAccessibilityAction={(event) => {
            if (event.nativeEvent.actionName === 'delete') onRemove?.()
          }}
        >
          {headerContent}
        </Pressable>
      ) : (
        <View className={headerLayout}>{headerContent}</View>
      )}
      {actions}
    </View>
  )

  return (
    <View
      className={
        builder
          ? 'w-full min-w-0 overflow-hidden rounded-[20px] bg-surface'
          : 'w-full min-w-0 rounded-[20px] bg-surface pb-[10px]'
      }
      testID={builder ? 'draft-exercise-card' : 'logger-exercise-card'}
    >
      {wrapHeader ? wrapHeader(header) : header}
      {children && (
        <View
          className={
            builder
              ? 'min-w-0 gap-compact border-t border-divider px-field py-field'
              : 'min-w-0 gap-compact border-t border-divider'
          }
        >
          {children}
        </View>
      )}
    </View>
  )
}
