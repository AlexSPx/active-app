import type { BottomTabBarButtonProps } from 'expo-router/js-tabs'
import { PlatformPressable } from 'expo-router/react-navigation'
import { Tabs, useFocusEffect } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { Keyboard, Platform, Text, View, useWindowDimensions } from 'react-native'
import { useCadenceColors } from '../../components/ui/useCadenceColors'
import { Dumbbell, History, Home, Library } from '../../components/ui/icons'
import { RunningWorkoutStrip } from '../../features/workout-session'
import { useRunningWorkoutStore } from '../../features/workout-session/stores/runningWorkoutStore'
import { AnimatedTabBar } from '../../navigation/AnimatedTabBar'
import { TabContentInsetContext } from '../../navigation/TabContentInset'
import { TabHeader } from '../../navigation/TabHeader'

const CONTENT_GAP = 16
const FLOATING_GAP = 8
const SIDE_GUTTER = 12
const MAX_BAR_WIDTH = 440
const TAB_ITEM_PADDING = 4
const TAB_LABEL_WIDTH = 48
const RUNNING_STRIP_ESTIMATED_HEIGHT = 48

function TabBarButton(props: BottomTabBarButtonProps) {
  const [pressed, setPressed] = useState(false)

  return (
    <PlatformPressable
      {...props}
      pressColor="transparent"
      pressOpacity={1}
      onPressIn={(event) => {
        setPressed(true)
        props.onPressIn?.(event)
      }}
      onPressOut={(event) => {
        setPressed(false)
        props.onPressOut?.(event)
      }}
      style={[
        props.style,
        {
          justifyContent: 'center',
          padding: 0,
          borderRadius: 28,
        },
      ]}
    >
      {pressed && (
        <View
          pointerEvents="none"
          accessible={false}
          className="bg-raised"
          style={{
            position: 'absolute',
            top: 4,
            bottom: 4,
            left: 4,
            right: 4,
            borderRadius: 9999,
            opacity: 0.5,
          }}
        />
      )}
      {props.children}
    </PlatformPressable>
  )
}

export default function TabLayout() {
  const colors = useCadenceColors()
  const { width, fontScale } = useWindowDimensions()
  const workoutRunning = useRunningWorkoutStore((state) => !!state.runningWorkout)
  const [keyboardVisible, setKeyboardVisible] = useState(false)
  const [runningStripHeight, setRunningStripHeight] = useState(RUNNING_STRIP_ESTIMATED_HEIGHT)
  const tabBarHeight = 64 + Math.max(0, fontScale - 1) * 16
  const barWidth = Math.min(width - SIDE_GUTTER * 2, MAX_BAR_WIDTH)
  const labelScaleLimit = Math.max(1, (barWidth / 4 - TAB_ITEM_PADDING * 2) / TAB_LABEL_WIDTH)
  const contentBottomClearance = keyboardVisible
    ? 0
    : tabBarHeight +
      FLOATING_GAP +
      CONTENT_GAP +
      (workoutRunning ? runningStripHeight + FLOATING_GAP : 0)

  useFocusEffect(
    useCallback(() => {
      setKeyboardVisible(false)
    }, [])
  )

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow'
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide'
    const show = Keyboard.addListener(showEvent, () => setKeyboardVisible(true))
    const hide = Keyboard.addListener(hideEvent, () => setKeyboardVisible(false))
    return () => {
      show.remove()
      hide.remove()
    }
  }, [])

  return (
    <TabContentInsetContext.Provider value={contentBottomClearance}>
      <View className="flex-1 bg-background">
        <Tabs
          tabBar={(props) =>
            keyboardVisible ? null : (
              <View
                pointerEvents="box-none"
                style={{
                  position: 'absolute',
                  left: 0,
                  right: 0,
                  bottom: FLOATING_GAP,
                  alignItems: 'center',
                  paddingHorizontal: SIDE_GUTTER,
                }}
              >
                <View
                  pointerEvents="box-none"
                  style={{ width: '100%', maxWidth: MAX_BAR_WIDTH, gap: FLOATING_GAP }}
                >
                  <RunningWorkoutStrip onHeightChange={setRunningStripHeight} />
                  <AnimatedTabBar {...props} />
                </View>
              </View>
            )
          }
          safeAreaInsets={{ top: 0, bottom: 0, left: 0, right: 0 }}
          screenOptions={{
            tabBarActiveTintColor: colors.foreground,
            tabBarInactiveTintColor: colors.muted,
            tabBarLabelPosition: 'below-icon',
            tabBarHideOnKeyboard: true,
            tabBarLabel: ({ children, color }) => (
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                maxFontSizeMultiplier={labelScaleLimit}
                style={{
                  alignSelf: 'stretch',
                  color,
                  fontFamily: 'DM Sans Medium',
                  fontSize: 12,
                  lineHeight: 16,
                  marginTop: 4,
                  textAlign: 'center',
                }}
              >
                {children}
              </Text>
            ),
            tabBarIconStyle: { width: 24, height: 24 },
            tabBarItemStyle: { padding: TAB_ITEM_PADDING },
            tabBarButton: (props) => <TabBarButton {...props} />,
            tabBarStyle: {
              height: tabBarHeight,
              borderTopWidth: 0,
              backgroundColor: 'transparent',
              elevation: 0,
            },
            sceneStyle: {
              backgroundColor: 'transparent',
            },
            header: ({ options }) => <TabHeader title={options.title ?? ''} />,
          }}
        >
          <Tabs.Screen
            name="index"
            options={{
              title: 'Home',
              tabBarAccessibilityLabel: 'Home',
              tabBarIcon: ({ color }) => <Home color={color} size={24} />,
            }}
          />
          <Tabs.Screen
            name="(history)"
            options={{
              title: 'History',
              tabBarAccessibilityLabel: 'History',
              tabBarIcon: ({ color }) => <History color={color} size={24} />,
              // Use the nested stack header for History screens
              headerShown: false,
            }}
          />
          <Tabs.Screen
            name="(workouts)"
            options={{
              title: 'Workouts',
              tabBarAccessibilityLabel: 'Workouts',
              tabBarIcon: ({ color }) => <Dumbbell color={color} size={24} />,
            }}
          />
          <Tabs.Screen
            name="exercises"
            options={{
              title: 'Exercises',
              tabBarAccessibilityLabel: 'Exercises',
              tabBarIcon: ({ color }) => <Library color={color} size={24} />,
            }}
          />
        </Tabs>
      </View>
    </TabContentInsetContext.Provider>
  )
}
