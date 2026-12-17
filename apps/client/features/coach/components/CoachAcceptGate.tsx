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
          paddingHorizontal: 20,
          paddingTop: 10,
          paddingBottom: 18,
          gap: 14,
        }}
      >
        <View style={{ gap: 8 }}>
          <Text
            style={{
              alignSelf: 'flex-start',
              backgroundColor: c.surface,
              color: c.ink,
              borderRadius: 18,
              paddingHorizontal: 12,
              paddingVertical: 6,
              fontFamily: 'DM Sans Semibold',
              fontSize: 12,
            }}
          >
            Optional setup
          </Text>
          <Text
            accessibilityRole="header"
            style={{
              color: c.ink,
              fontFamily: 'DM Sans Semibold',
              fontSize: 30,
              lineHeight: 34,
              letterSpacing: -1.3,
            }}
          >
            On-device Coach
          </Text>
          <Text
            style={{
              color: c.quiet,
              fontFamily: 'DM Sans',
              fontSize: 14,
              lineHeight: 20,
            }}
          >
            Download a model for offline workout drafts and training guidance. Training works
            without Coach.
          </Text>
        </View>

        <View
          style={{
            backgroundColor: c.surface,
            borderRadius: 22,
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
          <View
            style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 12 }}
          >
            <Text
              accessibilityRole="link"
              onPress={onOpenPrivacyPolicy}
              style={{
                color: c.plum,
                fontFamily: 'DM Sans Medium',
                fontSize: 13,
                minHeight: 44,
                paddingVertical: 12,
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
                minHeight: 44,
                paddingVertical: 12,
              }}
            >
              Terms of Service
            </Text>
          </View>
        </View>
        <Button className="min-h-[50px]" onPress={onAccept}>
          I understand, continue
        </Button>
        <View style={{ height: insets.bottom }} />
      </ScrollView>
    </View>
  )
}
