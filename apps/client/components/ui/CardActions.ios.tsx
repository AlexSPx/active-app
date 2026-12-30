import { ThemedHost } from './ThemedHost.ios'
import { ContextMenu, RNHostView, Text, VStack } from '@expo/ui/swift-ui'
import { font, frame, padding } from '@expo/ui/swift-ui/modifiers'
import { Pressable } from 'react-native'
import Swipeable from 'react-native-gesture-handler/ReanimatedSwipeable'
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated'
import type { CardActionsProps } from './CardActions'
import { UiText } from './Controls'
import { MenuItems } from './MenuItems.ios'

function SwipeButtons({
  actions,
  progress,
  close,
}: Pick<CardActionsProps, 'actions'> & {
  progress: SharedValue<number>
  close: () => void
}) {
  const width = actions.length * 96
  // The card itself can be transparent. Keep the buttons outside it while dragging.
  const style = useAnimatedStyle(() => ({
    transform: [{ translateX: width * (1 - progress.value) }],
  }))
  return (
    <Animated.View style={style} className="flex-row" accessibilityElementsHidden>
      {actions.map((action) => (
        <Pressable
          key={action.label}
          className={
            action.destructive
              ? 'items-center justify-center bg-surface'
              : 'items-center justify-center bg-accent'
          }
          style={{ width: 96 }}
          disabled={action.disabled}
          onPress={() => {
            close()
            action.onPress()
          }}
        >
          <UiText textRole={action.destructive ? 'bodyDestructive' : 'buttonOnAccent'}>
            {action.label}
          </UiText>
        </Pressable>
      ))}
    </Animated.View>
  )
}

export function CardActions({
  id,
  title,
  subtitle,
  detail,
  actions,
  swipeActions,
  children,
}: CardActionsProps) {
  if (!actions.length) return children
  const card = (
    <ThemedHost matchContents={{ vertical: true }}>
      <ContextMenu>
        <ContextMenu.Trigger>
          <RNHostView matchContents={{ vertical: true }}>{children}</RNHostView>
        </ContextMenu.Trigger>
        <ContextMenu.Preview>
          <VStack
            alignment="leading"
            spacing={8}
            modifiers={[frame({ width: 260, alignment: 'leading' }), padding({ all: 16 })]}
          >
            <Text modifiers={[font({ textStyle: 'headline' })]}>{title}</Text>
            <Text modifiers={[font({ textStyle: 'subheadline' })]}>{subtitle}</Text>
            {detail ? <Text modifiers={[font({ textStyle: 'body' })]}>{detail}</Text> : null}
          </VStack>
        </ContextMenu.Preview>
        <ContextMenu.Items>
          <MenuItems actions={actions} />
        </ContextMenu.Items>
      </ContextMenu>
    </ThemedHost>
  )
  if (!swipeActions.length) return card
  // FlashList recycles rows. A newly assigned item must always start closed.
  return (
    <Swipeable
      key={id}
      overshootRight={false}
      renderRightActions={(progress, _, methods) => (
        <SwipeButtons actions={swipeActions} progress={progress} close={methods.close} />
      )}
    >
      {card}
    </Swipeable>
  )
}
