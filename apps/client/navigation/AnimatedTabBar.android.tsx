import type { AnimatedTabBarProps } from './AnimatedTabBar'
import {
  AnimatedVisibility,
  EnterTransition,
  ExitTransition,
  FloatingActionButton,
  HorizontalFloatingToolbar,
  Host,
  Icon,
  Row,
  Text,
} from '@expo/ui/jetpack-compose'
import {
  background,
  clip,
  defaultMinSize,
  fillMaxWidth,
  height,
  padding,
  selectable,
  selectableGroup,
  semantics,
  Shapes,
  size,
  tween,
  weight,
} from '@expo/ui/jetpack-compose/modifiers'
import type { ImageSourcePropType } from 'react-native'
import { useResolveClassNames } from 'uniwind'
import { useCadenceColors } from '../components/ui/useCadenceColors'
import { useDockLayout } from './useDockLayout'
import { haptics } from '../utils/haptics'

const labelEnter = EnterTransition.fadeIn().plus(EnterTransition.expandHorizontally())
const labelExit = ExitTransition.fadeOut().plus(ExitTransition.shrinkHorizontally())
const selectionAnimation = tween({ durationMillis: 220 })

const icons: Record<string, ImageSourcePropType | undefined> = {
  index: require('../assets/icons/navigation/home.xml'),
  '(history)': require('../assets/icons/navigation/history.xml'),
  '(workouts)': require('../assets/icons/navigation/workouts.xml'),
  exercises: require('../assets/icons/navigation/exercises.xml'),
}

export function AnimatedTabBar(props: AnimatedTabBarProps) {
  return (
    <Host matchContents={{ vertical: true }} ignoreSafeAreaKeyboardInsets>
      <Toolbar {...props} />
    </Host>
  )
}

function Toolbar({ state, descriptors, emitter, navigateToTab, onOpenCoach }: AnimatedTabBarProps) {
  const colors = useCadenceColors()
  const { gap, coachSize, labelGap, labelPadding, largeText, height: barHeight } = useDockLayout()
  const surface = useResolveClassNames('bg-navigation')
  const selection = useResolveClassNames('bg-secondary-container')

  return (
    <Row
      modifiers={[fillMaxWidth()]}
      horizontalArrangement={{ spacedBy: gap }}
      verticalAlignment="center"
    >
      <HorizontalFloatingToolbar
        colors={{
          toolbarContainerColor: surface.backgroundColor,
          toolbarContentColor: colors.foreground,
        }}
        modifiers={[weight(1), height(barHeight)]}
      >
        <Row modifiers={[fillMaxWidth(), selectableGroup()]} verticalAlignment="center">
          {state.routes.map((route, index) => {
            const { options } = descriptors[route.key]
            const label =
              typeof options.tabBarLabel === 'string'
                ? options.tabBarLabel
                : (options.title ?? route.name)
            const accessibilityLabel = options.tabBarAccessibilityLabel ?? label
            const icon = icons[route.name]
            const selected = index === state.index
            const showLabel = selected || icon === undefined
            const press = () => {
              const event = emitter.emit({
                type: 'tabPress',
                target: route.key,
                canPreventDefault: true,
              })
              if (!selected && !event.defaultPrevented) {
                haptics.selection()
                navigateToTab(route.key)
              }
            }

            return (
              <Row
                key={route.key}
                horizontalArrangement="center"
                verticalAlignment="center"
                modifiers={[
                  ...(selected && !largeText ? [] : [weight(selected ? 2.5 : 1)]),
                  defaultMinSize({ minHeight: 48 }),
                  clip(Shapes.RoundedCorner(24)),
                  background(
                    selected ? (selection.backgroundColor ?? 'transparent') : 'transparent',
                    { animationSpec: selectionAnimation }
                  ),
                  selectable(selected, press, 'tab'),
                  ...(!showLabel ? [semantics({ contentDescription: accessibilityLabel })] : []),
                  padding(selected ? labelPadding : 0, 0, selected ? labelPadding : 0, 0),
                ]}
              >
                {icon !== undefined && (
                  <Icon
                    source={icon}
                    size={20}
                    tint={selected ? colors.onSecondaryContainer : colors.muted}
                  />
                )}
                <AnimatedVisibility
                  visible={showLabel}
                  enterTransition={labelEnter}
                  exitTransition={labelExit}
                >
                  <Text
                    color={selected ? colors.onSecondaryContainer : colors.muted}
                    modifiers={icon === undefined ? undefined : [padding(labelGap, 0, 0, 0)]}
                    style={{ typography: 'labelMedium', textAlign: 'center' }}
                    maxLines={1}
                    overflow="ellipsis"
                  >
                    {label}
                  </Text>
                </AnimatedVisibility>
              </Row>
            )
          })}
        </Row>
      </HorizontalFloatingToolbar>
      {onOpenCoach && (
        <FloatingActionButton
          onClick={onOpenCoach}
          containerColor={surface.backgroundColor}
          modifiers={[size(coachSize, coachSize), clip(Shapes.RoundedCorner(32))]}
        >
          <FloatingActionButton.Icon>
            <Icon
              source={require('../assets/icons/navigation/coach.xml')}
              size={22}
              tint={colors.foreground}
              contentDescription="Open Coach"
            />
          </FloatingActionButton.Icon>
        </FloatingActionButton>
      )}
    </Row>
  )
}
