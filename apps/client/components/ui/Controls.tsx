import { forwardRef, useEffect, useState, type ReactNode } from 'react'
import {
  I18nManager,
  Pressable,
  ActivityIndicator,
  Text,
  TextInput as NativeTextInput,
  View,
  type PressableProps,
  type TextInputProps,
  type TextProps,
  type ViewProps,
  type ViewInstance,
} from 'react-native'
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated'
import { haptics } from '../../utils/haptics'

const AnimatedPressable =
  typeof Animated.createAnimatedComponent === 'function'
    ? Animated.createAnimatedComponent(Pressable)
    : Pressable
const BUTTON_PRESS_SPRING = { damping: 18, stiffness: 360, mass: 0.6 }
const SEGMENT_PILL_SPRING = { damping: 22, stiffness: 260, mass: 0.7 }
const SEGMENT_PADDING = 4
const SEGMENT_GAP = 4
const TABULAR_NUMS_STYLE = { fontVariant: ['tabular-nums'] as 'tabular-nums'[] }

export type TextRole =
  | 'featuredTitle'
  | 'featuredBody'
  | 'featuredMeta'
  | 'featuredButton'
  | 'heroHeading'
  | 'sectionHeading'
  | 'rowTitle'
  | 'rowSummary'
  | 'metric'
  | 'screenTitle'
  | 'compactScreenTitle'
  | 'cardTitle'
  | 'cardTitleMuted'
  | 'body'
  | 'bodyEmphasis'
  | 'bodyMuted'
  | 'caption'
  | 'meta'
  | 'metaPill'
  | 'captionEmphasis'
  | 'captionOnAccent'
  | 'captionOnSessionComplete'
  | 'captionOnSecondary'
  | 'buttonOnAccent'
  | 'captionDestructive'
  | 'bodyDestructive'
  | 'bodyOnAccent'

const textClasses: Record<TextRole, string> = {
  featuredTitle: 'text-workout-header font-dm-semibold text-on-featured',
  featuredBody: 'text-body font-dm-regular text-on-featured',
  featuredMeta: 'text-caption font-dm-regular text-featured-muted',
  featuredButton: 'text-body font-dm-semibold text-on-accent',
  heroHeading: 'text-[30px] leading-[34px] tracking-[-1.4px] font-dm-semibold text-foreground',
  sectionHeading: 'text-[20px] leading-[25px] tracking-[-0.65px] font-dm-semibold text-foreground',
  rowTitle: 'text-[16px] leading-[21px] tracking-[-0.25px] font-dm-semibold text-foreground',
  rowSummary: 'text-[13px] leading-[18px] font-dm-regular text-muted',
  metric: 'text-[28px] leading-[34px] tracking-[-1px] font-dm-semibold text-foreground',
  screenTitle: 'text-screen-title font-dm-semibold text-foreground',
  compactScreenTitle: 'text-screen-title-compact font-dm-semibold text-foreground',
  cardTitle: 'text-card-title font-dm-semibold text-foreground',
  cardTitleMuted: 'text-card-title font-dm-semibold text-muted',
  body: 'text-body font-dm-regular text-foreground',
  bodyEmphasis: 'text-body font-dm-medium text-foreground',
  bodyMuted: 'text-body font-dm-regular text-muted',
  caption: 'text-caption font-dm-regular text-muted',
  meta: 'text-meta font-dm-regular text-muted',
  metaPill: 'text-meta-pill font-dm-medium text-accent',
  captionEmphasis: 'text-caption font-dm-semibold text-accent',
  captionOnAccent: 'text-caption font-dm-medium text-on-accent',
  captionOnSessionComplete: 'text-caption font-dm-medium text-on-session-complete',
  captionOnSecondary: 'text-caption font-dm-medium text-on-secondary-container',
  buttonOnAccent: 'text-button-label font-dm-semibold text-on-accent',
  captionDestructive: 'text-caption font-dm-regular text-destructive',
  bodyDestructive: 'text-body font-dm-semibold text-destructive',
  bodyOnAccent: 'text-body font-dm-semibold text-on-accent',
}

// className adds layout and state utilities; use typed variants for visual changes so styling
// never depends on the order of conflicting Tailwind classes.
export function UiText({
  textRole = 'body',
  className = '',
  tabular,
  style,
  ...props
}: TextProps & { textRole?: TextRole; className?: string; tabular?: boolean }) {
  const useTabular = tabular ?? textRole === 'metric'
  return (
    <Text
      className={`${textClasses[textRole]} ${className}`}
      style={useTabular ? (style ? [TABULAR_NUMS_STYLE, style] : TABULAR_NUMS_STYLE) : style}
      {...props}
    />
  )
}

type ButtonVariant = 'primary' | 'featured' | 'surface' | 'secondary' | 'selected' | 'ghost'
type ButtonShape = 'button' | 'control' | 'card' | 'pill' | 'cardTop' | 'cardBottom'
type ButtonDensity = 'regular' | 'compact' | 'card' | 'none'

const buttonClasses: Record<ButtonVariant, string> = {
  featured:
    'min-h-action bg-accent items-center justify-center active:opacity-80 focus:border-2 focus:border-on-accent',
  primary:
    'min-h-touch bg-accent items-center justify-center active:opacity-80 focus:border-2 focus:border-foreground',
  surface:
    'min-h-touch border border-divider bg-surface items-center justify-center active:bg-raised focus:border-2 focus:border-accent',
  secondary:
    'min-h-touch bg-secondary-container items-center justify-center active:opacity-80 focus:border-2 focus:border-accent',
  selected:
    'min-h-touch border border-accent bg-secondary-container items-center justify-center active:opacity-80 focus:border-2 focus:border-accent',
  ghost:
    'min-h-touch items-center justify-center active:bg-raised focus:border-2 focus:border-accent',
}

const buttonShapeClasses: Record<ButtonShape, string> = {
  button: 'rounded-button',
  control: 'rounded-control',
  card: 'rounded-card',
  pill: 'rounded-full',
  cardTop: 'rounded-t-[22px] rounded-b-[6px]',
  cardBottom: 'rounded-t-[6px] rounded-b-[22px]',
}

const buttonDensityClasses: Record<ButtonDensity, string> = {
  regular: 'px-field',
  compact: 'px-compact',
  card: 'p-card',
  none: 'px-0',
}

export type ButtonProps = Omit<PressableProps, 'children' | 'style'> & {
  children: ReactNode
  variant?: ButtonVariant
  shape?: ButtonShape
  density?: ButtonDensity
  loading?: boolean
  className?: string
}

const buttonTextClasses: Record<ButtonVariant, string> = {
  featured: 'text-body font-dm-medium text-on-accent',
  primary: 'text-body font-dm-medium text-on-accent',
  surface: 'text-body font-dm-medium text-foreground',
  secondary: 'text-body font-dm-medium text-on-secondary-container',
  selected: 'text-body font-dm-medium text-on-secondary-container',
  ghost: 'text-body font-dm-medium text-foreground',
}

export const Button = forwardRef<ViewInstance, ButtonProps>(function Button(
  {
    children,
    variant = 'primary',
    shape = 'button',
    density = 'regular',
    loading = false,
    className = '',
    disabled = false,
    accessibilityRole = 'button',
    accessibilityState,
    onPressIn,
    onPressOut,
    ...props
  },
  ref
) {
  const isDisabled = disabled || loading
  const reducedMotion = useReducedMotion()
  const scale = useSharedValue(1)
  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }))
  const content =
    typeof children === 'string' || typeof children === 'number' ? (
      <Text className={buttonTextClasses[variant]}>{children}</Text>
    ) : (
      children
    )

  return (
    <AnimatedPressable
      ref={ref}
      {...props}
      style={animatedStyle}
      className={`${buttonClasses[variant]} ${buttonShapeClasses[shape]} ${buttonDensityClasses[density]} ${isDisabled ? 'opacity-50' : ''} ${className}`}
      disabled={isDisabled}
      accessibilityRole={accessibilityRole}
      aria-checked={props['aria-checked'] ?? accessibilityState?.checked}
      accessibilityState={{ ...(accessibilityState ?? {}), busy: loading, disabled: isDisabled }}
      onPressIn={(event) => {
        if (!isDisabled && !reducedMotion) {
          scale.value = withSpring(0.97, BUTTON_PRESS_SPRING)
        }
        onPressIn?.(event)
      }}
      onPressOut={(event) => {
        if (!reducedMotion) {
          scale.value = withSpring(1, BUTTON_PRESS_SPRING)
        }
        onPressOut?.(event)
      }}
    >
      {loading ? (
        <View className="flex-row items-center gap-compact">
          <ActivityIndicator
            size="small"
            colorClassName={
              variant === 'primary' || variant === 'featured'
                ? 'accent-on-accent'
                : 'accent-foreground'
            }
          />
          {content}
        </View>
      ) : (
        content
      )}
    </AnimatedPressable>
  )
})

export type IconButtonProps = Omit<ButtonProps, 'accessibilityLabel'> & {
  accessibilityLabel: string
}

export const IconButton = forwardRef<ViewInstance, IconButtonProps>(function IconButton(
  { className = '', ...props },
  ref
) {
  return <Button ref={ref} density="compact" className={`min-w-touch ${className}`} {...props} />
})

export function Surface({
  className = '',
  variant = 'card',
  ...props
}: Omit<ViewProps, 'style'> & { className?: string; variant?: 'card' | 'settings' }) {
  const variantClasses =
    variant === 'settings'
      ? 'overflow-hidden rounded-settings bg-surface'
      : 'gap-field rounded-card bg-surface p-card'

  return <View {...props} className={`border border-divider ${variantClasses} ${className}`} />
}

export function SettingsGroup({
  title,
  children,
  className = '',
}: {
  title: string
  children: ReactNode
  className?: string
}) {
  return (
    <View className={`gap-field ${className}`}>
      <UiText accessibilityRole="header" textRole="captionEmphasis" className="px-field">
        {title}
      </UiText>
      <Surface variant="settings" className="py-compact">
        {children}
      </Surface>
    </View>
  )
}

type SettingsRowProps = Omit<PressableProps, 'children' | 'style'> & {
  title: string
  description?: ReactNode
  icon: ReactNode
  trailing?: ReactNode
  className?: string
}

export const SettingsRow = forwardRef<ViewInstance, SettingsRowProps>(function SettingsRow(
  { title, description, icon, trailing, accessibilityLabel, className = '', ...props },
  ref
) {
  return (
    <Pressable
      ref={ref}
      {...props}
      className={`-my-1 min-h-touch flex-row items-center justify-between gap-field px-2 py-2 hover:bg-raised active:bg-raised focus:border-2 focus:border-accent ${className}`}
      accessibilityRole="button"
      accessibilityLabel={
        accessibilityLabel ??
        (typeof description === 'string' ? `${title}, ${description}` : undefined)
      }
    >
      <View className="h-touch w-touch items-center justify-center rounded-control bg-raised">
        {icon}
      </View>
      <View className="flex-1 gap-compact">
        <UiText textRole="bodyEmphasis">{title}</UiText>
        {typeof description === 'string' ? (
          <UiText textRole="caption">{description}</UiText>
        ) : (
          description
        )}
      </View>
      {trailing}
    </Pressable>
  )
})

export type SegmentedOption<T extends string> = { value: T; label: string }

export function SegmentedSelection<T extends string>({
  value,
  options,
  onValueChange,
  accessibilityLabel,
  disabled = false,
  className = '',
}: {
  value: T
  options: readonly SegmentedOption<T>[]
  onValueChange: (value: T) => void
  accessibilityLabel: string
  disabled?: boolean
  className?: string
}) {
  const [containerWidth, setContainerWidth] = useState(0)
  const reducedMotion = useReducedMotion()
  const isRTL = Boolean(I18nManager?.isRTL)
  const selectedIndex = Math.max(
    0,
    options.findIndex((option) => option.value === value)
  )
  const indicatorIndex = useSharedValue(selectedIndex)
  const segmentWidth =
    options.length > 0
      ? Math.max(
          0,
          (containerWidth - SEGMENT_PADDING * 2 - SEGMENT_GAP * (options.length - 1)) /
            options.length
        )
      : 0

  useEffect(() => {
    indicatorIndex.value = reducedMotion
      ? selectedIndex
      : withSpring(selectedIndex, SEGMENT_PILL_SPRING)
  }, [indicatorIndex, reducedMotion, selectedIndex])

  const pillStyle = useAnimatedStyle(() => ({
    transform: [
      {
        translateX:
          (isRTL ? -indicatorIndex.value : indicatorIndex.value) * (segmentWidth + SEGMENT_GAP),
      },
    ],
  }))

  return (
    <View
      className={`relative flex-row gap-compact rounded-control bg-raised p-compact ${className}`}
      accessibilityRole="radiogroup"
      accessibilityLabel={accessibilityLabel}
      onLayout={(event) => {
        const nextWidth = event.nativeEvent.layout.width
        setContainerWidth((prev) => (Math.abs(prev - nextWidth) > 0.5 ? nextWidth : prev))
      }}
    >
      {containerWidth > 0 && options.length > 0 && (
        <Animated.View
          pointerEvents="none"
          accessible={false}
          className="rounded-button border border-accent bg-secondary-container"
          style={[
            {
              position: 'absolute',
              start: SEGMENT_PADDING,
              top: SEGMENT_PADDING,
              bottom: SEGMENT_PADDING,
              width: segmentWidth,
            },
            pillStyle,
          ]}
        />
      )}
      {options.map((option) => {
        const selected = value === option.value
        return (
          <Button
            key={option.value}
            variant={selected && containerWidth === 0 ? 'selected' : 'ghost'}
            className="flex-1"
            disabled={disabled}
            accessibilityRole="radio"
            accessibilityLabel={option.label}
            accessibilityState={{ checked: selected }}
            onPress={() => {
              if (option.value !== value) {
                haptics.selection()
                onValueChange(option.value)
              }
            }}
          >
            <Text
              className={
                selected
                  ? 'text-body font-dm-medium text-on-secondary-container'
                  : 'text-body font-dm-medium text-foreground'
              }
            >
              {option.label}
            </Text>
          </Button>
        )
      })}
    </View>
  )
}

export function TextField({
  className = '',
  disabled = false,
  invalid = false,
  backgroundTone = 'raised',
  appearance = 'standard',
  tone = 'default',
  id,
  editable,
  ...props
}: Omit<TextInputProps, 'style'> & {
  className?: string
  disabled?: boolean
  id?: string
  invalid?: boolean
  backgroundTone?: 'raised' | 'background'
  ref?: React.Ref<import('react-native').TextInputInstance>
  appearance?: 'standard' | 'measurement' | 'compactSet'
  tone?: 'default' | 'session-complete'
}) {
  const isCompactSet = appearance === 'compactSet'
  const complete = isCompactSet && tone === 'session-complete'
  const appearanceClasses =
    appearance === 'measurement'
      ? 'min-h-[65px] py-field pr-9 text-center text-[26px] font-dm-medium'
      : 'h-action px-field text-body font-dm-regular'

  const fieldClasses = isCompactSet
    ? `relative min-h-touch w-full rounded-[10px] p-0 text-center font-dm-semibold text-[16px] tracking-[-0.4px] focus:border focus:border-accent ${complete ? 'text-on-session-complete' : 'text-foreground'}`
    : `rounded-control border ${invalid ? 'border-destructive' : 'border-divider'} ${backgroundTone === 'background' ? 'bg-background' : 'bg-raised'} ${appearanceClasses} text-foreground focus:border-accent`

  return (
    <NativeTextInput
      {...props}
      nativeID={id}
      editable={disabled ? false : editable}
      placeholderTextColorClassName={complete ? 'accent-on-session-complete' : 'accent-muted'}
      cursorColorClassName="accent-accent"
      underlineColorAndroid={isCompactSet ? 'transparent' : props.underlineColorAndroid}
      className={`${fieldClasses} ${disabled ? 'opacity-50' : ''} ${className}`}
    />
  )
}

export function UiBadge({
  children,
  variant = 'primary',
  icon,
  className = '',
}: {
  children: ReactNode
  variant?: 'primary' | 'secondary' | 'pill' | 'success' | 'warning'
  icon?: ReactNode
  className?: string
}) {
  const secondary = variant === 'secondary'
  const pill = variant === 'pill'
  const backgroundClass = secondary || pill ? 'bg-raised' : 'bg-accent'
  const shapeClass = pill
    ? 'gap-1 rounded-full px-2 py-1'
    : 'gap-compact rounded-control px-compact py-compact'
  return (
    <View
      className={`flex-row items-center self-start ${shapeClass} ${backgroundClass} ${className}`}
    >
      {icon}
      <UiText textRole={pill ? 'metaPill' : secondary ? 'bodyEmphasis' : 'bodyOnAccent'}>
        {children}
      </UiText>
    </View>
  )
}

export function Divider({ className = '' }: { className?: string }) {
  return <View accessibilityRole="none" className={`h-px bg-divider ${className}`} />
}
