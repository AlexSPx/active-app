import { useState } from 'react'
import { Switch, View } from 'react-native'
import { SettingsPage } from '../../components/settings/SettingsPage'
import {
  ChoiceChips,
  TrainingLocationFields,
} from '../../components/settings/TrainingLocationFields'
import { Button, TextField, UiText } from '../../components/ui/Controls'
import {
  emptyCoachMemory,
  extraEquipment,
  movementLimits,
  type CoachMemory,
} from '../../../../coach/src/memory'
import { getCoachCatalog } from '../../../../coach/src/v2/catalogPool'
import { saveSettingsProfile, useSettingsStore } from '../../features/settings/stores/settingsStore'
import {
  durations,
  experienceLevels,
  goals,
  weekdays,
} from '../../features/settings/trainingPreferences'
import { getProfileScope } from '../../lib/profileScope'

const catalog = getCoachCatalog()
const names = new Map(catalog.map((item) => [item.id, item.name]))

function toggle<T>(values: T[], value: T) {
  return values.includes(value) ? values.filter((v) => v !== value) : [...values, value]
}

function ExerciseChoices({
  value,
  onChange,
}: {
  value: CoachMemory
  onChange: (next: CoachMemory) => void
}) {
  const [query, setQuery] = useState('')
  const search = query.toLowerCase().trim()
  const matches = search
    ? catalog.filter((item) => item.name.toLowerCase().includes(search)).slice(0, 5)
    : []
  const selected = [...value.preferred, ...value.avoided]
  const ids = [...new Set([...matches.map((item) => item.id), ...selected])]
  return (
    <>
      <UiText textRole="bodyEmphasis">Exercise preferences</UiText>
      <UiText textRole="caption">
        Coach favors preferred exercises when they fit and skips avoided exercises in new plans. Tap
        a selection again to remove it.
      </UiText>
      <TextField
        accessibilityLabel="Search exercises"
        placeholder="Search exercises"
        value={query}
        onChangeText={setQuery}
      />
      {search && !matches.length && <UiText textRole="caption">No matching exercises.</UiText>}
      {ids.map((id) => (
        <View key={id} className="gap-compact">
          <UiText textRole="body">{names.get(id) ?? id}</UiText>
          <ChoiceChips
            options={['Prefer', 'Avoid']}
            selected={
              value.preferred.includes(id) ? 'Prefer' : value.avoided.includes(id) ? 'Avoid' : null
            }
            pick={(pick) =>
              onChange({
                ...value,
                preferred:
                  pick === 'Prefer'
                    ? toggle(value.preferred, id)
                    : value.preferred.filter((item) => item !== id),
                avoided:
                  pick === 'Avoid'
                    ? toggle(value.avoided, id)
                    : value.avoided.filter((item) => item !== id),
              })
            }
          />
        </View>
      ))}
    </>
  )
}

export default function CoachMemoryScreen() {
  const current = useSettingsStore((state) => state.coachMemory)
  const training = useSettingsStore((state) => state.trainingPreferences)
  const [scope] = useState(getProfileScope)
  const [memory, setMemory] = useState(current)
  const [draft, setDraft] = useState(training)
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const dirty = JSON.stringify([memory, draft]) !== JSON.stringify([current, training])

  async function save() {
    setStatus('saving')
    try {
      await saveSettingsProfile(scope, { coachMemory: memory, trainingPreferences: draft })
      setStatus('saved')
    } catch {
      setStatus('error')
    }
  }

  return (
    <SettingsPage
      title="Coach memory"
      footer={
        <>
          {status === 'error' && (
            <UiText textRole="captionDestructive" accessibilityLiveRegion="polite">
              Couldn’t save changes. Try again.
            </UiText>
          )}
          {status === 'saved' && !dirty && (
            <UiText textRole="caption" accessibilityLiveRegion="polite">
              Changes saved.
            </UiText>
          )}
          <Button disabled={!dirty} loading={status === 'saving'} onPress={save}>
            Save changes
          </Button>
        </>
      }
    >
      <View className="flex-row items-center gap-field">
        <UiText className="flex-1" textRole="bodyEmphasis">
          Use memory across chats
        </UiText>
        <Switch
          accessibilityLabel="Use memory across chats"
          value={memory.enabled}
          onValueChange={(enabled) => setMemory({ ...memory, enabled })}
        />
      </View>
      <UiText textRole="bodyMuted">
        Coach uses the preferences you save here on this device. Chat requests can change a plan
        without changing your defaults. Turning memory off keeps your settings and past chats.
      </UiText>
      <UiText textRole="cardTitle">Training preferences</UiText>
      <UiText textRole="caption">These settings are shared with your training profile.</UiText>
      <TrainingLocationFields value={draft} onChange={setDraft} />
      <UiText textRole="bodyEmphasis">Goals</UiText>
      <ChoiceChips
        options={goals}
        selected={draft.goals}
        pick={(goal) => setDraft({ ...draft, goals: toggle(draft.goals, goal) })}
      />
      <UiText textRole="bodyEmphasis">Experience</UiText>
      <ChoiceChips
        options={experienceLevels}
        selected={draft.experience}
        pick={(level) =>
          setDraft({ ...draft, experience: level === draft.experience ? null : level })
        }
      />
      <UiText textRole="bodyEmphasis">Training days</UiText>
      <ChoiceChips
        options={weekdays}
        selected={draft.days}
        pick={(day) => setDraft({ ...draft, days: toggle(draft.days, day) })}
      />
      <UiText textRole="bodyEmphasis">Session length</UiText>
      <ChoiceChips
        options={durations}
        selected={draft.duration}
        pick={(duration) =>
          setDraft({ ...draft, duration: duration === draft.duration ? null : duration })
        }
      />
      <UiText textRole="cardTitle">Coach only</UiText>
      <UiText textRole="bodyEmphasis">Additional equipment</UiText>
      <ChoiceChips
        options={extraEquipment}
        selected={memory.equipment}
        pick={(item) => setMemory({ ...memory, equipment: toggle(memory.equipment, item) })}
      />
      <UiText textRole="bodyEmphasis">Movement limitations</UiText>
      <UiText textRole="caption">
        Coach filters common movements associated with these limitations. Review each exercise for
        your needs.
      </UiText>
      <ChoiceChips
        options={movementLimits}
        selected={memory.limitations}
        pick={(item) => setMemory({ ...memory, limitations: toggle(memory.limitations, item) })}
      />
      <ExerciseChoices value={memory} onChange={setMemory} />
      <Button
        variant="secondary"
        onPress={() => setMemory({ ...emptyCoachMemory(), enabled: memory.enabled })}
      >
        Clear Coach-only preferences
      </Button>
    </SettingsPage>
  )
}
