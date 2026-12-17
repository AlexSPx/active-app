import type { ReactNode } from 'react'
import { Pressable, View } from 'react-native'
import { UiText } from './Controls'

type ExerciseCardProps = {
  title: string
  summary: string
  children?: ReactNode
  actions?: ReactNode
  leading?: ReactNode
  variant: 'builder' | 'logger'
  titleSize?: number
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
  leading,
  variant,
  titleSize,
  expanded,
  onToggle,
  onRemove,
  wrapHeader,
}: ExerciseCardProps) {
  const builder = variant === 'builder'
  const titleAndSummary = (
    <View className="min-w-0 flex-1 gap-[2px]">
      <UiText
        accessibilityRole={onToggle ? undefined : 'header'}
        textRole={builder ? 'bodyEmphasis' : 'cardTitle'}
        style={titleSize ? { fontSize: titleSize, letterSpacing: -0.55 } : undefined}
      >
        {title}
      </UiText>
      <UiText textRole="caption">{summary}</UiText>
    </View>
  )
  const header = (
    <View
      testID={builder ? 'draft-exercise-card-header' : undefined}
      className={
        'min-h-touch min-w-0 flex-row items-center gap-compact px-2 ' +
        (builder ? 'bg-surface' : '')
      }
    >
      {onToggle ? (
        <Pressable
          className="min-h-[52px] min-w-0 flex-1 flex-row items-center gap-[9px] rounded-control px-compact focus:bg-raised active:bg-raised"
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
          {leading}
          {titleAndSummary}
        </Pressable>
      ) : (
        <>
          {leading}
          {titleAndSummary}
        </>
      )}
      {actions}
    </View>
  )

  return (
    <View
      className={
        builder
          ? 'w-full min-w-0 overflow-hidden rounded-[20px] bg-surface'
          : 'w-full min-w-0 gap-compact rounded-[20px] bg-surface pb-[10px]'
      }
      testID={builder ? 'draft-exercise-card' : 'logger-exercise-card'}
    >
      {wrapHeader ? wrapHeader(header) : header}
      {children && (
        <View
          className={
            builder
              ? 'min-w-0 gap-compact border-t border-divider px-field py-field'
              : 'min-w-0 gap-compact'
          }
        >
          {children}
        </View>
      )}
    </View>
  )
}
