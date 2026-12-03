import type { BottomTabBarProps } from 'expo-router/js-tabs'
import {
  Box,
  Column,
  HorizontalFloatingToolbar,
  Host,
  Icon,
  Row,
  Text,
  useMaterialColors,
} from '@expo/ui/jetpack-compose'
import {
  background,
  clip,
  defaultMinSize,
  fillMaxWidth,
  padding,
  selectable,
  selectableGroup,
  semantics,
  Shapes,
  size,
  weight,
} from '@expo/ui/jetpack-compose/modifiers'
import { useWindowDimensions, type ImageSourcePropType } from 'react-native'
import { useSettingsStore } from '../features/settings/stores/settingsStore'

const TOOLBAR_HORIZONTAL_INSETS = 48
const TAB_LABEL_WIDTH = 59

const icons: Record<string, ImageSourcePropType | undefined> = {
  index: require('../assets/icons/navigation/home.xml'),
  '(history)': require('../assets/icons/navigation/history.xml'),
  '(workouts)': require('../assets/icons/navigation/workouts.xml'),
  exercises: require('../assets/icons/navigation/exercises.xml'),
}

export function AnimatedTabBar(props: BottomTabBarProps) {
  const theme = useSettingsStore((store) => store.theme)

  return (
    <Host
      colorScheme={theme === 'system' ? undefined : theme}
      matchContents={{ vertical: true }}
      ignoreSafeAreaKeyboardInsets
    >
      <Toolbar {...props} />
    </Host>
  )
}

function Toolbar({ state, descriptors, emitter, navigateToTab }: BottomTabBarProps) {
  const colors = useMaterialColors()
  const { width, fontScale } = useWindowDimensions()
  const widthPerTab = (width - TOOLBAR_HORIZONTAL_INSETS) / state.routes.length
  const compact = widthPerTab < TAB_LABEL_WIDTH * fontScale

  return (
    <HorizontalFloatingToolbar modifiers={[fillMaxWidth()]}>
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
          const showLabel = !compact || selected || icon === undefined
          const press = () => {
            const event = emitter.emit({
              type: 'tabPress',
              target: route.key,
              canPreventDefault: true,
            })
            if (!selected && !event.defaultPrevented) navigateToTab(route.key)
          }

          return (
            <Column
              key={route.key}
              horizontalAlignment="center"
              verticalArrangement={showLabel ? { spacedBy: 2 } : 'center'}
              modifiers={[
                weight(compact && selected ? 2.5 : 1),
                defaultMinSize({ minHeight: 48 }),
                clip(Shapes.RoundedCorner(24)),
                selectable(selected, press, 'tab'),
                ...(showLabel ? [] : [semantics({ contentDescription: accessibilityLabel })]),
                padding(0, 4, 0, 4),
              ]}
            >
              {icon !== undefined && (
                <Box
                  contentAlignment="center"
                  modifiers={[
                    size(48, 28),
                    clip(Shapes.RoundedCorner(14)),
                    ...(selected ? [background(colors.secondaryContainer)] : []),
                  ]}
                >
                  <Icon
                    source={icon}
                    size={20}
                    tint={selected ? colors.onSecondaryContainer : colors.onSurfaceVariant}
                  />
                </Box>
              )}
              {showLabel && (
                <Text
                  color={selected ? colors.onSurface : colors.onSurfaceVariant}
                  style={{ typography: 'labelMedium', textAlign: 'center' }}
                  maxLines={1}
                  overflow="ellipsis"
                >
                  {label}
                </Text>
              )}
            </Column>
          )
        })}
      </Row>
    </HorizontalFloatingToolbar>
  )
}
