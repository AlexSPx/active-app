import { useState } from 'react'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { ScrollView, View } from 'react-native'
import { Button, UiText } from '../../components/ui/Controls'
import { ChoiceChips } from '../../components/settings/TrainingLocationFields'
import { coachDownloadGB } from '../../../../coach/src/runtime/coachDownloads'

export default function CoachBrief() {
  const { kind } = useLocalSearchParams<{ kind: string }>()
  const routine = kind === 'routine'
  const router = useRouter()
  const [focus, setFocus] = useState('Full')
  const [equipment, setEquipment] = useState('Bodyweight')
  const [time, setTime] = useState('30 min')
  const [days, setDays] = useState('3')
  const plan = routine ? `a weekly routine with ${days} workouts` : 'one workout'
  const prompt = `Build me ${plan} for ${focus.toLowerCase()} body training. Each workout should take ${time}. ${equipment === 'Full gym' ? 'I have access to a full gym.' : equipment === 'Bodyweight' ? 'Use bodyweight exercises only.' : 'I only have dumbbells.'}`
  return (
    <View className="mx-auto w-full max-w-[460px] flex-1 bg-background px-page pb-field">
      <ScrollView contentContainerStyle={{ paddingVertical: 10, gap: 8 }}>
        <UiText textRole="bodyMuted">You can edit your request before sending it.</UiText>
        <UiText textRole="bodyEmphasis">Body focus</UiText>
        <ChoiceChips
          compact
          options={['Full', 'Upper', 'Lower']}
          selected={focus}
          pick={setFocus}
        />
        <UiText textRole="bodyEmphasis">Equipment</UiText>
        <ChoiceChips
          compact
          options={['Bodyweight', 'Dumbbells', 'Full gym']}
          selected={equipment}
          pick={setEquipment}
        />
        <UiText textRole="bodyEmphasis">Time per workout</UiText>
        <ChoiceChips
          compact
          options={['15 min', '30 min', '45 min']}
          selected={time}
          pick={setTime}
        />
        {routine && (
          <>
            <UiText textRole="bodyEmphasis">Workouts per week</UiText>
            <ChoiceChips compact options={['2', '3', '4', '5']} selected={days} pick={setDays} />
          </>
        )}
        <UiText textRole="caption">
          Coach runs on this device. First use requires a {coachDownloadGB} GB download that you
          confirm in Coach.
        </UiText>
      </ScrollView>
      <Button
        shape="pill"
        onPress={() => router.push({ pathname: '/coach', params: { setupPrompt: prompt } })}
      >
        Open Coach
      </Button>
    </View>
  )
}
