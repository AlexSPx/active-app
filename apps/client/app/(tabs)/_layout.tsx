import type { BottomTabBarButtonProps, BottomTabBarProps } from 'expo-router/js-tabs'
import { PlatformPressable } from 'expo-router/react-navigation'
import { Link, Tabs, useFocusEffect, useRouter } from 'expo-router'
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Keyboard,
  Platform,
  Pressable,
  Text,
  View,
  useWindowDimensions,
  type LayoutChangeEvent,
} from 'react-native'
import { MessageCircle } from 'lucide-react-native'
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import { Dumbbell, History, Home, Library } from '../../components/ui/icons'
import { useCadenceColors } from '../../components/ui/useCadenceColors'
import { RunningWorkoutStrip } from '../../features/workout-session'
import { useRunningWorkoutStore } from '../../features/workout-session/stores/runningWorkoutStore'
import { AnimatedTabBar } from '../../navigation/AnimatedTabBar'
import { TabContentInsetContext } from '../../navigation/TabContentInset'
import { TabHeader } from '../../navigation/TabHeader'

const TAB_BAR_MARGIN = 8
const CONTENT_GAP = 16
const CONTROLS_GAP = 8
const RUNNING_STRIP_ESTIMATED_HEIGHT = 48
const TAB_SAFE_AREA_INSETS = { top: 0, bottom: 0, left: 0, right: 0 }
const TAB_BAR_LABEL_STYLE = {
  fontFamily: 'DM Sans Medium',
  fontSize: 12,
  lineHeight: 16,
  marginTop: 4,
} as const
const TAB_BAR_ICON_STYLE = { width: 24, height: 24 } as const
const TAB_BAR_ITEM_STYLE = { padding: 4 } as const
const SCENE_STYLE = { backgroundColor: 'transparent' } as const

function renderTabBarButton(props: BottomTabBarButtonProps) {
  return <TabBarButton {...props} />
}

function renderTabHeader({ options }: { options: { title?: string } }) {
  return <TabHeader title={options.title ?? ''} />
}

function TabBarButton(props: BottomTabBarButtonProps) {
  const reducedMotion = useReducedMotion()
  const pressProgress = useSharedValue(0)
  const overlayStyle = useAnimatedStyle(() => ({
    opacity: pressProgress.value * 0.5,
    transform: [{ scale: 0.96 + pressProgress.value * 0.04 }],
  }))

  return (
    <PlatformPressable
      {...props}
      pressColor="transparent"
      pressOpacity={1}
      onPressIn={(event) => {
        pressProgress.value = reducedMotion ? 1 : withTiming(1, { duration: 90 })
        props.onPressIn?.(event)
      }}
      onPressOut={(event) => {
        pressProgress.value = reducedMotion ? 0 : withTiming(0, { duration: 140 })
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
      <Animated.View
        pointerEvents="none"
        accessible={false}
        className="bg-secondary-container"
        style={[
          {
            position: 'absolute',
            top: 4,
            bottom: 4,
            left: -4,
            right: -4,
            borderRadius: 9999,
          },
          overlayStyle,
        ]}
      />
      {props.children}
    </PlatformPressable>
  )
}

export default function TabLayout() {
  const { fontScale } = useWindowDimensions()
  const router = useRouter()
  const colors = useCadenceColors()
  const nativeCoach = Platform.OS === 'android'
  const workoutRunning = useRunningWorkoutStore((state) => !!state.runningWorkout)
  const [keyboardVisible, setKeyboardVisible] = useState(false)
  const [runningStripHeight, setRunningStripHeight] = useState(RUNNING_STRIP_ESTIMATED_HEIGHT)
  const [androidBarHeight, setAndroidBarHeight] = useState(0)
  const tabBarHeight = Math.max(72, 72 + (fontScale - 1) * 18)
  const visibleBarHeight =
    Platform.OS === 'android' && androidBarHeight > 0 ? androidBarHeight : tabBarHeight
  const contentBottomClearance = keyboardVisible
    ? 0
    : workoutRunning
      ? visibleBarHeight + TAB_BAR_MARGIN + runningStripHeight + CONTROLS_GAP + CONTENT_GAP
      : visibleBarHeight + TAB_BAR_MARGIN + CONTENT_GAP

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

  const handleOpenCoach = useCallback(() => router.push('/coach'), [router])
  const handleRunningStripHeight = useCallback((nextHeight: number) => {
    setRunningStripHeight((prev) => (Math.abs(prev - nextHeight) > 0.5 ? nextHeight : prev))
  }, [])
  const handleAndroidBarLayout = useCallback((event: LayoutChangeEvent) => {
    if (Platform.OS !== 'android') return
    const nextHeight = event.nativeEvent.layout.height
    setAndroidBarHeight((prev) => (Math.abs(prev - nextHeight) > 0.5 ? nextHeight : prev))
  }, [])

  const renderTabBar = useCallback(
    (props: BottomTabBarProps) =>
      keyboardVisible ? null : (
        <View
          style={{
            position: 'absolute',
            left: 16,
            right: 16,
            bottom: TAB_BAR_MARGIN,
            gap: CONTROLS_GAP,
          }}
        >
          <RunningWorkoutStrip onHeightChange={handleRunningStripHeight} />
          <View
            onLayout={handleAndroidBarLayout}
            style={{ flexDirection: 'row', alignItems: 'stretch', gap: CONTROLS_GAP }}
          >
            <View style={{ flex: 1 }}>
              <AnimatedTabBar {...props} onOpenCoach={nativeCoach ? handleOpenCoach : undefined} />
            </View>
            {!nativeCoach && (
              <Link href="/coach" asChild>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Open Coach"
                  className="items-center justify-center rounded-full bg-surface active:bg-raised"
                  style={{ width: 68, minHeight: tabBarHeight, gap: 4 }}
                >
                  <MessageCircle color={colors.foreground} size={24} />
                  <Text
                    className="font-dm-medium text-foreground"
                    style={{ fontSize: 12 }}
                    numberOfLines={1}
                    maxFontSizeMultiplier={1.5}
                  >
                    Coach
                  </Text>
                </Pressable>
              </Link>
            )}
          </View>
        </View>
      ),
    [
      keyboardVisible,
      handleRunningStripHeight,
      handleAndroidBarLayout,
      nativeCoach,
      handleOpenCoach,
      tabBarHeight,
      colors.foreground,
    ]
  )

  const screenOptions = useMemo(
    () => ({
      tabBarActiveTintColor: colors.onSecondaryContainer,
      tabBarInactiveTintColor: colors.muted,
      tabBarLabelPosition: 'below-icon' as const,
      tabBarHideOnKeyboard: true,
      tabBarAllowFontScaling: true,
      tabBarLabelStyle: TAB_BAR_LABEL_STYLE,
      tabBarIconStyle: TAB_BAR_ICON_STYLE,
      tabBarItemStyle: TAB_BAR_ITEM_STYLE,
      tabBarButton: renderTabBarButton,
      tabBarStyle: {
        height: tabBarHeight,
        borderTopWidth: 0,
        backgroundColor: 'transparent',
        elevation: 0,
      },
      sceneStyle: SCENE_STYLE,
      header: renderTabHeader,
    }),
    [colors.onSecondaryContainer, colors.muted, tabBarHeight]
  )

  return (
    <TabContentInsetContext.Provider value={contentBottomClearance}>
      <View className="flex-1 bg-background">
        <Tabs
          tabBar={renderTabBar}
          safeAreaInsets={TAB_SAFE_AREA_INSETS}
          screenOptions={screenOptions}
        >
          <Tabs.Screen
            name="index"
            options={{
              title: 'Today',
              tabBarLabel: 'Home',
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
              tabBarLabel: 'Workouts',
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
