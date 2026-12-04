import { useState } from 'react'
import { Redirect, Stack } from 'expo-router'
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  TextInput,
  View,
} from 'react-native'
import { Button, UiText } from '../../components/ui/Controls'
import { Check } from '../../components/ui/icons'
import { useCadenceColors } from '../../components/ui/useCadenceColors'

const sampleSets = [
  { previous: { weight: '60', reps: '8' }, weight: '62.5', reps: '8', completed: false },
  { previous: { weight: '60', reps: '8' }, weight: '62.5', reps: '8', completed: false },
  { previous: { weight: '60', reps: '7' }, weight: '62.5', reps: '8', completed: false },
  { previous: null, weight: '62.5', reps: '8', completed: false },
]

type SampleSet = (typeof sampleSets)[number]
const numericFields: ('weight' | 'reps')[] = ['weight', 'reps']

function canLog({ weight, reps }: SampleSet) {
  return (
    /^\d+(?:[.,]\d+)?$/.test(weight.trim()) &&
    Number.isFinite(Number(weight.replace(',', '.'))) &&
    /^\d+$/.test(reps.trim()) &&
    Number.isSafeInteger(Number(reps)) &&
    Number(reps) > 0
  )
}

export default function WorkoutLogPreviewRoute() {
  if (!__DEV__) return <Redirect href="/settings" />
  return <WorkoutLogPreview />
}

function WorkoutLogPreview() {
  const colors = useCadenceColors()
  const [sets, setSets] = useState(sampleSets)
  const [finished, setFinished] = useState(false)
  const completed = sets.filter((set) => set.completed).length
  const nextSet = sets.findIndex((set) => !set.completed)

  function updateSet(index: number, update: Partial<Omit<SampleSet, 'previous'>>) {
    setSets((current) => current.map((set, i) => (index === i ? { ...set, ...update } : set)))
  }

  return (
    <KeyboardAvoidingView
      className="flex-1 bg-background"
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <Stack.Screen options={{ title: 'Sample workout' }} />
      <ScrollView className="flex-1" keyboardShouldPersistTaps="handled">
        <View className="w-full max-w-[540px] self-center gap-field px-page py-field">
          <View>
            <UiText accessibilityRole="header" textRole="compactScreenTitle">
              Barbell bench press
            </UiText>
            <UiText textRole="caption" className="mt-compact">
              {finished ? 'Sample complete' : 'Tap a previous result to copy it.'}
            </UiText>
          </View>

          <View>
            <View className="flex-row items-center gap-compact pb-compact">
              <UiText textRole="caption" className="w-7 text-center">
                Set
              </UiText>
              <UiText textRole="caption" className="w-[72px] text-center">
                Previous
              </UiText>
              <UiText textRole="caption" className="flex-1 text-center">
                kg
              </UiText>
              <UiText textRole="caption" className="flex-1 text-center">
                Reps
              </UiText>
              <UiText textRole="caption" className="w-action text-center">
                Done
              </UiText>
            </View>

            {sets.map((set, index) => {
              const { previous } = set
              const number = index + 1
              const isNext = index === nextSet
              const completionDisabled = finished || (!set.completed && !canLog(set))
              return (
                <View
                  key={number}
                  className={`min-h-action min-w-0 flex-row items-center gap-compact rounded-control ${isNext ? 'bg-raised' : set.completed ? 'bg-surface' : ''}`}
                >
                  <UiText
                    textRole={isNext ? 'captionEmphasis' : 'caption'}
                    className="w-7 text-center"
                    accessibilityLabel={isNext ? `Set ${number}, up next` : `Set ${number}`}
                  >
                    {number}
                  </UiText>
                  {previous && !finished && !set.completed ? (
                    <Button
                      variant="ghost"
                      density="compact"
                      className="min-h-action w-[72px]"
                      onPress={() => updateSet(index, previous)}
                      accessibilityLabel={`Copy previous set ${number}, ${previous.weight} kilograms, ${previous.reps} reps`}
                    >
                      <UiText textRole="captionEmphasis">
                        {previous.weight} × {previous.reps}
                      </UiText>
                    </Button>
                  ) : (
                    <UiText
                      textRole="caption"
                      className="w-[72px] text-center"
                      accessibilityLabel={previous ? undefined : 'No previous result'}
                    >
                      {previous ? `${previous.weight} × ${previous.reps}` : '—'}
                    </UiText>
                  )}
                  {numericFields.map((field) => (
                    <View key={field} className="min-w-0 flex-1 items-center justify-center">
                      <View
                        pointerEvents="none"
                        className={`absolute h-7 w-[90%] max-w-[64px] rounded-md ${isNext ? 'bg-background' : set.completed ? '' : 'bg-surface'}`}
                      />
                      <TextInput
                        className="h-action w-full p-0 text-center font-dm-medium text-body text-foreground focus:text-accent"
                        underlineColorAndroid="transparent"
                        cursorColor={colors.accent}
                        accessibilityLabel={`Set ${number} ${field === 'weight' ? 'weight in kilograms' : 'reps'}`}
                        keyboardType={field === 'weight' ? 'decimal-pad' : 'number-pad'}
                        value={set[field]}
                        editable={!finished && !set.completed}
                        onChangeText={(value) => updateSet(index, { [field]: value })}
                      />
                    </View>
                  ))}
                  <Pressable
                    className="h-action w-action items-center justify-center active:opacity-70 focus:border focus:border-accent"
                    disabled={completionDisabled}
                    onPress={() => updateSet(index, { completed: !set.completed })}
                    accessibilityRole="checkbox"
                    accessibilityLabel={`Set ${number} completed`}
                    accessibilityState={{
                      checked: set.completed,
                      disabled: completionDisabled,
                    }}
                  >
                    <View
                      className={`h-7 w-7 items-center justify-center ${set.completed ? 'rounded-md bg-accent' : isNext && !completionDisabled ? 'rounded-full bg-accent' : 'rounded-full border border-divider'}`}
                    >
                      <Check
                        size={16}
                        color={
                          set.completed || (isNext && !completionDisabled)
                            ? colors.onAccent
                            : colors.muted
                        }
                        aria-hidden
                      />
                    </View>
                  </Pressable>
                </View>
              )
            })}
          </View>

          <View className="flex-row flex-wrap items-center justify-between gap-field border-t border-divider pt-field">
            <View className="min-w-[104px] flex-1 gap-compact">
              <UiText textRole="caption" accessibilityLiveRegion="polite">
                {completed} of {sets.length} sets complete
              </UiText>
              <View className="flex-row gap-compact" aria-hidden>
                {sets.map((set, index) => (
                  <View
                    key={index}
                    className={`h-1.5 flex-1 rounded-full ${set.completed ? 'bg-accent' : 'bg-divider'}`}
                  />
                ))}
              </View>
            </View>
            {finished ? (
              <Button
                className="min-h-action rounded-full"
                onPress={() => {
                  setSets(sampleSets)
                  setFinished(false)
                }}
              >
                Restart sample
              </Button>
            ) : (
              <Button
                variant={completed === sets.length ? 'primary' : 'secondary'}
                className="min-h-action rounded-full"
                disabled={completed !== sets.length}
                onPress={() => setFinished(true)}
              >
                Finish sample
              </Button>
            )}
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  )
}
