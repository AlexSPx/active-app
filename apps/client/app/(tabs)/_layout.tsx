import { DockBackdrop } from '../../navigation/DockBackdrop'
import type { BottomTabBarButtonProps, BottomTabBarProps } from 'expo-router/js-tabs'
import { PlatformPressable } from 'expo-router/react-navigation'
import { Link, Tabs, useFocusEffect, usePathname, useRouter } from 'expo-router'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Keyboard, Platform, Pressable, View, type LayoutChangeEvent } from 'react-native'
import { useDockGlass } from '../../navigation/useDockGlass'
import { dockShadow, useDockLayout } from '../../navigation/useDockLayout'
import { LinearGradient } from 'expo-linear-gradient'
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import { Clock, Dumbbell, Home, Library, MessageCircle } from '../../navigation/DockIcons'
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
} as const
const TAB_BAR_ICON_STYLE = { width: 20, height: 20 } as const
const SCENE_STYLE = { backgroundColor: 'transparent' } as const

function renderTabBarButton(props: BottomTabBarButtonProps) {
  return <TabBarButton {...props} />
}

function renderTabHeader({ options }: { options: { title?: string } }) {
  return <TabHeader title={options.title ?? ''} />
}

function TabBarButton(props: BottomTabBarButtonProps) {
  const { labelPadding } = useDockLayout()
  const reducedMotion = useReducedMotion()
  const selected = props['aria-selected'] === true
  const pressProgress = useSharedValue(0)
  const overlayStyle = useAnimatedStyle(() => ({
    opacity: selected ? 1 : pressProgress.value * 0.5,
    transform: [{ scale: 1 - pressProgress.value * 0.03 }],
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
          paddingVertical: 0,
          paddingHorizontal: selected ? labelPadding : 0,
          flex: 1,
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
            top: 0,
            bottom: 0,
            left: 0,
            right: 0,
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
  const { side, gap, coachSize, height: tabBarHeight } = useDockLayout()
  const pathname = usePathname()
  const router = useRouter()
  const colors = useCadenceColors()
  const glassScheme = useDockGlass()
  const nativeCoach = Platform.OS === 'android'
  const workoutRunning = useRunningWorkoutStore((state) => !!state.runningWorkout)
  const [keyboardVisible, setKeyboardVisible] = useState(false)
  const [runningStripHeight, setRunningStripHeight] = useState(RUNNING_STRIP_ESTIMATED_HEIGHT)
  const [androidBarHeight, setAndroidBarHeight] = useState(0)
  const hideDock = keyboardVisible || pathname.startsWith('/record/')
  const visibleBarHeight =
    Platform.OS === 'android' && androidBarHeight > 0 ? androidBarHeight : tabBarHeight
  const contentBottomClearance = hideDock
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
      hideDock ? null : (
        <View
          style={{
            position: 'absolute',
            pointerEvents: 'box-none',
            left: side,
            right: side,
            bottom: TAB_BAR_MARGIN,
            gap: CONTROLS_GAP,
          }}
        >
          <LinearGradient
            pointerEvents="none"
            colors={[`${colors.background}00`, colors.background, colors.background]}
            locations={glassScheme ? [0, 0.75, 1] : [0, 0.5, 1]}
            style={{
              position: 'absolute',
              // Fade the last few points of scrolling content without obscuring the glass.
              ...(glassScheme ? { height: 32 } : { top: -4 }),
              bottom: -TAB_BAR_MARGIN,
              left: -side,
              right: -side,
            }}
          />
          <RunningWorkoutStrip onHeightChange={handleRunningStripHeight} />
          <View
            onLayout={handleAndroidBarLayout}
            style={{ flexDirection: 'row', alignItems: 'center', gap }}
          >
            <View style={{ flex: 1 }}>
              <AnimatedTabBar
                {...props}
                glassScheme={glassScheme}
                onOpenCoach={nativeCoach ? handleOpenCoach : undefined}
              />
            </View>
            {!nativeCoach && (
              <Link href="/coach" asChild>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Open Coach"
                  className={
                    glassScheme
                      ? 'items-center justify-center'
                      : 'items-center justify-center rounded-full bg-navigation active:bg-raised'
                  }
                  style={{ width: coachSize, height: coachSize, ...(!glassScheme && dockShadow) }}
                >
                  {({ pressed }) => (
                    <>
                      {glassScheme && <DockBackdrop scheme={glassScheme} radius={coachSize / 2} />}
                      <MessageCircle
                        color={colors.foreground}
                        size={22}
                        opacity={pressed && glassScheme ? 0.6 : 1}
                      />
                    </>
                  )}
                </Pressable>
              </Link>
            )}
          </View>
        </View>
      ),
    [
      glassScheme,
      hideDock,
      side,
      gap,
      coachSize,
      colors.background,
      handleRunningStripHeight,
      handleAndroidBarLayout,
      nativeCoach,
      handleOpenCoach,
      colors.foreground,
    ]
  )

  const ios = Platform.OS === 'ios'
  const screenOptions = useMemo(
    () => ({
      tabBarActiveTintColor: ios ? colors.accent : colors.onSecondaryContainer,
      tabBarInactiveTintColor: ios ? colors.foreground : colors.muted,
      tabBarLabelPosition: ios ? ('below-icon' as const) : ('beside-icon' as const),
      tabBarHideOnKeyboard: true,
      // iOS tab buttons provide the system Large Content Viewer on long press.
      tabBarAllowFontScaling: !ios,
      tabBarLabelStyle: ios
        ? { fontSize: 10, fontWeight: '600' as const, lineHeight: 13 }
        : TAB_BAR_LABEL_STYLE,
      tabBarItemStyle: ios ? { flex: 1, flexBasis: 0, minWidth: 0 } : undefined,
      tabBarIconStyle: ios ? { width: 24, height: 24 } : TAB_BAR_ICON_STYLE,
      tabBarButton: ios ? undefined : renderTabBarButton,
      tabBarStyle: {
        height: tabBarHeight,
        paddingTop: 4,
        paddingBottom: 4,
        paddingHorizontal: 4,
        borderTopWidth: 0,
        backgroundColor: 'transparent',
        elevation: 0,
      },
      sceneStyle: SCENE_STYLE,
      ...(Platform.OS === 'ios' ? { headerShown: false } : { header: renderTabHeader }),
    }),
    [ios, colors.accent, colors.foreground, colors.onSecondaryContainer, colors.muted, tabBarHeight]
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
              tabBarIcon: ({ color }) => <Home color={color} size={ios ? 22 : 20} />,
            }}
          />
          <Tabs.Screen
            name="(history)"
            options={{
              title: 'History',
              tabBarAccessibilityLabel: 'History',
              tabBarIcon: ({ color }) => <Clock color={color} size={ios ? 22 : 20} />,
              // Use the nested stack header for History screens
              headerShown: false,
            }}
          />
          <Tabs.Screen
            name="(workouts)"
            options={{
              title: pathname.endsWith('/routines') ? 'Routines' : 'Workouts',
              tabBarLabel: 'Workouts',
              tabBarAccessibilityLabel: 'Workouts',
              tabBarIcon: ({ color }) => <Dumbbell color={color} size={ios ? 22 : 20} />,
            }}
          />
          <Tabs.Screen
            name="exercises"
            options={{
              title: 'Exercises',
              tabBarAccessibilityLabel: 'Exercises',
              tabBarIcon: ({ color }) => <Library color={color} size={ios ? 22 : 20} />,
            }}
          />
        </Tabs>
      </View>
    </TabContentInsetContext.Provider>
  )
}
