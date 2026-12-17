import { Switch, View } from 'react-native'
import { Clock3 } from '../../../components/ui/icons'
import { UiText } from '../../../components/ui/Controls'
import { useCadenceColors } from '../../../components/ui/useCadenceColors'
import { suggestedWorkout } from '../../settings/trainingPreferences'
import {
  ChoiceChips,
  TrainingLocationFields,
} from '../../../components/settings/TrainingLocationFields'
import type { useRegistrationController } from '../useRegistrationController'
import { coachDownloadGB } from '../../coach/runtime/coachDownloads'

export function TrainingSteps({
  registration: r,
}: {
  registration: ReturnType<typeof useRegistrationController>
}) {
  const colors = useCadenceColors()
  const t = r.training
  switch (r.step) {
    case 'equipment':
      return <TrainingLocationFields value={t} onChange={r.setTraining} />
    case 'logging':
      return (
        <>
          <View className="gap-card rounded-settings bg-featured p-card">
            <View className="flex-row items-center gap-2">
              <Clock3 size={22} color={colors.featuredMuted} aria-hidden />
              <UiText textRole="featuredBody">Automatic rest timer</UiText>
            </View>
            <UiText
              textRole="featuredTitle"
              className="text-center"
              accessibilityLiveRegion="polite"
              style={{ fontSize: 52, lineHeight: 62, fontVariant: ['tabular-nums'] }}
            >
              {r.restSeconds
                ? `${Math.floor(r.restSeconds / 60)}:${String(r.restSeconds % 60).padStart(2, '0')}`
                : 'Off'}
            </UiText>
            <UiText textRole="featuredMeta" className="text-center">
              {r.restSeconds
                ? 'Starts when you finish a set.'
                : 'Finishing a set won’t start a timer.'}
            </UiText>
          </View>
          <ChoiceChips
            options={['60 s', '90 s', '120 s', 'Off']}
            selected={r.restSeconds ? `${r.restSeconds} s` : 'Off'}
            pick={(v) => r.setRestSeconds(v === 'Off' ? 0 : parseInt(v, 10))}
          />
          <View className="mt-field gap-field rounded-settings bg-surface p-card">
            <View className="flex-row items-center gap-field">
              <View className="flex-1 gap-compact">
                <UiText textRole="bodyEmphasis">Reps in reserve</UiText>
                <UiText textRole="caption">
                  Log how many more reps you could have done at the end of each set.
                </UiText>
              </View>
              <Switch
                accessibilityLabel="Reps in reserve"
                value={r.showRir}
                onValueChange={r.setShowRir}
                trackColor={{ true: colors.accent }}
              />
            </View>
            {r.showRir && (
              <UiText textRole="captionEmphasis">Example · 8 reps with 2 left in reserve</UiText>
            )}
          </View>
        </>
      )
    case 'coach':
      return (
        <>
          <UiText textRole="captionEmphasis">Optional · Runs on your device.</UiText>
          <UiText textRole="bodyMuted">Plan a workout or ask about rest times.</UiText>
          <UiText textRole="caption">Try asking</UiText>
          <View className="rounded-settings rounded-bl-[5px] bg-surface p-card">
            <UiText textRole="body">{suggestedWorkout(t)}.</UiText>
          </View>
          <UiText textRole="bodyEmphasis">{coachDownloadGB} GB model download</UiText>
          <UiText textRole="bodyMuted">
            You’ll confirm the download in Coach. Allow extra space for verification. You can also
            set up Coach later.
          </UiText>
        </>
      )
    default:
      return null
  }
}
