import type { BottomTabBarButtonProps } from 'expo-router/js-tabs'
import { PlatformPressable } from 'expo-router/react-navigation'
import { Link, Tabs, useFocusEffect, useRouter } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { Keyboard, Platform, Pressable, Text, View, useWindowDimensions } from 'react-native'
import { MessageCircle } from 'lucide-react-native'
import { Dumbbell, History, Home, Library } from '../../components/ui/icons'
import { useCadenceColors } from '../../components/ui/useCadenceColors'
import { isCoachAvailable } from '../../features/coach/availability'
import { RunningWorkoutStrip } from '../../features/workout-session'
import { useRunningWorkoutStore } from '../../features/workout-session/stores/runningWorkoutStore'
import { AnimatedTabBar } from '../../navigation/AnimatedTabBar'
import { TabContentInsetContext } from '../../navigation/TabContentInset'
import { TabHeader } from '../../navigation/TabHeader'

const TAB_BAR_MARGIN = 8
const CONTENT_GAP = 16
const CONTROLS_GAP = 8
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
          className="bg-secondary-container"
          style={{
            position: 'absolute',
            top: 4,
            bottom: 4,
            left: -4,
            right: -4,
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
  const { fontScale } = useWindowDimensions()
  const router = useRouter()
  const colors = useCadenceColors()
  const coachAvailable = isCoachAvailable()
  const nativeCoach = Platform.OS === 'android' && coachAvailable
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

  return (
    <TabContentInsetContext.Provider value={contentBottomClearance}>
      <View className="flex-1 bg-background">
        <Tabs
          tabBar={(props) =>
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
                <RunningWorkoutStrip onHeightChange={setRunningStripHeight} />
                <View
                  onLayout={(event) => {
                    if (Platform.OS === 'android') {
                      setAndroidBarHeight(event.nativeEvent.layout.height)
                    }
                  }}
                  style={{ flexDirection: 'row', alignItems: 'stretch', gap: CONTROLS_GAP }}
                >
                  <View style={{ flex: 1 }}>
                    <AnimatedTabBar
                      {...props}
                      onOpenCoach={nativeCoach ? () => router.push('/coach') : undefined}
                    />
                  </View>
                  {coachAvailable && !nativeCoach && (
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
            )
          }
          safeAreaInsets={{ top: 0, bottom: 0, left: 0, right: 0 }}
          screenOptions={{
            tabBarActiveTintColor: colors.onSecondaryContainer,
            tabBarInactiveTintColor: colors.muted,
            tabBarLabelPosition: 'below-icon',
            tabBarHideOnKeyboard: true,
            tabBarAllowFontScaling: true,
            tabBarLabelStyle: {
              fontFamily: 'DM Sans Medium',
              fontSize: 12,
              lineHeight: 16,
              marginTop: 4,
            },
            tabBarIconStyle: { width: 24, height: 24 },
            tabBarItemStyle: { padding: 4 },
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
