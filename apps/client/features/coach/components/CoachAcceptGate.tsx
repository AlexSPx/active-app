import { Pressable, ScrollView, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { ArrowLeft, Cpu, Dumbbell, Flag, ShieldAlert } from 'lucide-react-native'
import { Button } from '../../../components/ui/Controls'

export interface CoachAcceptGateColors {
  canvas: string
  ink: string
  quiet: string
  surface: string
  line: string
  plum: string
  featured: string
  onFeatured: string
}

export function CoachAcceptGate({
  colors: c,
  onBack,
  onAccept,
  onOpenPrivacyPolicy,
  onOpenTerms,
}: {
  colors: CoachAcceptGateColors
  onBack: () => void
  onAccept: () => void
  onOpenPrivacyPolicy: () => void
  onOpenTerms: () => void
}) {
  const insets = useSafeAreaInsets()

  const items = [
    {
      icon: Cpu,
      title: 'Runs on your device',
      body: 'AI Coach downloads model files and runs locally on your phone. Your prompts and workout history are not sent to a remote AI service.',
    },
    {
      icon: ShieldAlert,
      title: 'Not medical advice',
      body: 'Suggestions and workout drafts can be inaccurate or unsuitable. Review exercises, sets, and loads before training, and consult a healthcare professional about pain or injuries.',
    },
    {
      icon: Flag,
      title: 'Optional reporting',
      body: 'You can report unsafe or inaccurate Coach replies in the app. Nothing is sent unless you choose to submit a report.',
    },
  ]

  return (
    <View
      style={{
        flex: 1,
        backgroundColor: c.canvas,
        paddingTop: insets.top + 10,
      }}
    >
      <View
        style={{
          width: '100%',
          maxWidth: 680,
          alignSelf: 'center',
          paddingHorizontal: 16,
          paddingBottom: 12,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back"
          onPress={onBack}
          className="focus:border focus:border-accent active:bg-raised"
          style={{
            width: 44,
            height: 44,
            borderRadius: 22,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: c.surface,
            borderWidth: 1,
            borderColor: c.line,
          }}
        >
          <ArrowLeft color={c.plum} size={20} />
        </Pressable>
        <View
          style={{
            width: 56,
            height: 56,
            borderRadius: 28,
            backgroundColor: c.featured,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Dumbbell color={c.onFeatured} size={26} />
        </View>
        <View style={{ width: 44 }} />
      </View>

      <ScrollView
        bounces={false}
        overScrollMode="never"
        contentContainerStyle={{
          width: '100%',
          maxWidth: 680,
          alignSelf: 'center',
          flexGrow: 1,
          justifyContent: 'center',
          paddingHorizontal: 22,
          paddingTop: 10,
          paddingBottom: 18,
          gap: 20,
        }}
      >
        <View style={{ alignItems: 'center', gap: 8 }}>
          <Text
            accessibilityRole="header"
            style={{
              color: c.ink,
              fontFamily: 'DM Sans Semibold',
              fontSize: 25,
              lineHeight: 30,
              textAlign: 'center',
            }}
          >
            Before you use AI Coach
          </Text>
          <Text
            style={{
              color: c.quiet,
              fontFamily: 'DM Sans',
              fontSize: 14,
              lineHeight: 20,
              textAlign: 'center',
            }}
          >
            AI Coach generates workout drafts and training guidance using on-device AI.
          </Text>
        </View>

        <View
          style={{
            backgroundColor: c.surface,
            borderColor: c.line,
            borderWidth: 1,
            borderRadius: 20,
            padding: 17,
            gap: 15,
          }}
        >
          {items.map(({ icon: Icon, title, body }) => (
            <View key={title} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
              <View
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 10,
                  backgroundColor: c.canvas,
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginTop: 2,
                }}
              >
                <Icon size={17} color={c.plum} />
              </View>
              <View style={{ flex: 1, gap: 3 }}>
                <Text
                  style={{
                    color: c.ink,
                    fontFamily: 'DM Sans Semibold',
                    fontSize: 15,
                    lineHeight: 20,
                  }}
                >
                  {title}
                </Text>
                <Text
                  style={{
                    color: c.quiet,
                    fontFamily: 'DM Sans',
                    fontSize: 13,
                    lineHeight: 19,
                  }}
                >
                  {body}
                </Text>
              </View>
            </View>
          ))}
        </View>

        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 20 }}>
          <Text
            accessibilityRole="link"
            onPress={onOpenPrivacyPolicy}
            style={{
              color: c.plum,
              fontFamily: 'DM Sans Medium',
              fontSize: 13,
              textDecorationLine: 'underline',
            }}
          >
            Privacy Policy
          </Text>
          <Text
            accessibilityRole="link"
            onPress={onOpenTerms}
            style={{
              color: c.plum,
              fontFamily: 'DM Sans Medium',
              fontSize: 13,
              textDecorationLine: 'underline',
            }}
          >
            Terms of Service
          </Text>
        </View>
      </ScrollView>

      <View
        style={{
          width: '100%',
          maxWidth: 680,
          alignSelf: 'center',
          paddingHorizontal: 22,
          paddingTop: 12,
          paddingBottom: Math.max(insets.bottom, 16) + 6,
        }}
      >
        <Button onPress={onAccept}>I understand, continue</Button>
      </View>
    </View>
  )
}
