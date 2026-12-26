import { Pressable, ScrollView, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { ArrowLeft, Cpu, Flag, MessageCircle, ShieldAlert } from 'lucide-react-native'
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
        paddingTop: insets.top,
      }}
    >
      <View
        style={{
          width: '100%',
          maxWidth: 680,
          alignSelf: 'center',
          minHeight: 53,
          paddingHorizontal: 8,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 3,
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
          }}
        >
          <ArrowLeft color={c.ink} size={21} />
        </Pressable>
        <Text
          accessibilityRole="header"
          style={{
            flex: 1,
            color: c.ink,
            fontFamily: 'DM Sans Semibold',
            fontSize: 23,
            letterSpacing: -0.7,
          }}
        >
          Coach
        </Text>
      </View>

      <ScrollView
        bounces={false}
        overScrollMode="never"
        contentContainerStyle={{
          width: '100%',
          maxWidth: 680,
          alignSelf: 'center',
          flexGrow: 1,
          paddingHorizontal: 16,
          paddingTop: 8,
          paddingBottom: 18,
          gap: 14,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View
            style={{
              width: 34,
              height: 34,
              borderRadius: 17,
              backgroundColor: c.featured,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <MessageCircle color={c.onFeatured} size={18} />
          </View>
          <View style={{ flex: 1 }}>
            <Text
              accessibilityRole="header"
              style={{
                color: c.ink,
                fontFamily: 'DM Sans Semibold',
                fontSize: 20,
                lineHeight: 25,
                letterSpacing: -0.5,
              }}
            >
              On-device Coach
            </Text>
            <Text style={{ color: c.quiet, fontFamily: 'DM Sans', fontSize: 12, lineHeight: 17 }}>
              Optional setup · Training works without Coach
            </Text>
          </View>
        </View>

        <Text
          style={{
            color: c.quiet,
            fontFamily: 'DM Sans',
            fontSize: 13,
            lineHeight: 20,
          }}
        >
          Download a model for offline workout drafts and training guidance.
        </Text>

        <View
          style={{
            borderWidth: 1,
            borderColor: c.line,
            borderRadius: 15,
            paddingHorizontal: 12,
          }}
        >
          {items.map(({ icon: Icon, title, body }, index) => (
            <View
              key={title}
              style={{
                flexDirection: 'row',
                alignItems: 'flex-start',
                gap: 12,
                paddingVertical: 12,
                borderBottomWidth: index < items.length - 1 ? 1 : 0,
                borderColor: c.line,
              }}
            >
              <View
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 12,
                  backgroundColor: c.surface,
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginTop: 2,
                }}
              >
                <Icon size={17} color={c.plum} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text
                  style={{
                    color: c.ink,
                    fontFamily: 'DM Sans Semibold',
                    fontSize: 14,
                    lineHeight: 19,
                  }}
                >
                  {title}
                </Text>
                <Text
                  style={{
                    color: c.quiet,
                    fontFamily: 'DM Sans',
                    fontSize: 12,
                    lineHeight: 18,
                  }}
                >
                  {body}
                </Text>
              </View>
            </View>
          ))}
        </View>

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 16 }}>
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

        <Button shape="pill" className="min-h-[44px]" onPress={onAccept}>
          I understand, continue
        </Button>
        <View style={{ height: insets.bottom }} />
      </ScrollView>
    </View>
  )
}
