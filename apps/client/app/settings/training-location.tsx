import { useState } from 'react'
import { SettingsPage } from '../../components/settings/SettingsPage'
import { TrainingLocationFields } from '../../components/settings/TrainingLocationFields'
import { Button, UiText } from '../../components/ui/Controls'
import { saveSettingsProfile, useSettingsStore } from '../../features/settings/stores/settingsStore'
import { getProfileScope } from '../../lib/profileScope'

export default function TrainingLocationScreen() {
  const current = useSettingsStore((state) => state.trainingPreferences)
  const [scope] = useState(getProfileScope)
  const [draft, setDraft] = useState(current)
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const dirty =
    current.place !== draft.place ||
    current.equipment.length !== draft.equipment.length ||
    current.equipment.some((item) => !draft.equipment.includes(item))
  async function save() {
    setStatus('saving')
    try {
      await saveSettingsProfile(scope, {
        trainingPreferences: { ...current, place: draft.place, equipment: draft.equipment },
      })
      setStatus('saved')
    } catch {
      setStatus('error')
    }
  }
  return (
    <SettingsPage
      title="Location and equipment"
      footer={
        <>
          {status === 'error' && (
            <UiText textRole="captionDestructive" accessibilityLiveRegion="polite">
              Couldn’t save changes. Try again.
            </UiText>
          )}
          {status === 'saved' && !dirty && (
            <UiText textRole="caption" accessibilityLiveRegion="polite">
              Training preferences saved.
            </UiText>
          )}
          <Button disabled={!dirty} loading={status === 'saving'} onPress={save}>
            Save changes
          </Button>
        </>
      }
    >
      <TrainingLocationFields
        value={draft}
        onChange={(next) => {
          setDraft(next)
          if (status !== 'saving') setStatus('idle')
        }}
      />
    </SettingsPage>
  )
}
