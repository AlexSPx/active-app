import { useEffect, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { launchFacade } from '../launch/launchFacade'
import { registrationFormSchema, type RegistrationFormData } from '../../lib/schemas/forms'
import type { User } from '../../types/api'

import { isCoachAvailable } from '../coach/availability'
import { progressionOnly } from '../coach/runtime/modelManifest'
import { emptyTrainingPreferences } from '../settings/trainingPreferences'

export const registrationSteps = [
  'agreement',
  'equipment',
  'personal',
  'logging',
  'notifications',
  'coach',
] as const
export type RegistrationStep = (typeof registrationSteps)[number]

export type RegistrationAdvanceResult =
  | { kind: 'blocked' }
  | { kind: 'advanced'; step: RegistrationStep }
  | { kind: 'complete'; values: RegistrationFormData }

export function useRegistrationController(user: User | null) {
  const [step, setStep] = useState<RegistrationStep>('agreement')
  const coachAvailable = isCoachAvailable() && !progressionOnly
  const stepCount = registrationSteps.length - (coachAvailable ? 0 : 1)
  const [training, setTraining] = useState(emptyTrainingPreferences)
  const [restSeconds, setRestSeconds] = useState(90)
  const [showRir, setShowRir] = useState(false)
  const [agreementAccepted, setAgreementAccepted] = useState(false)
  const [direction, setDirection] = useState<'forward' | 'back'>('forward')
  const initialized = useRef(false)

  const form = useForm<RegistrationFormData>({
    resolver: zodResolver(registrationFormSchema),
    defaultValues: {
      email: '',
      isWorkOSAuth: false,
      username: '',
      firstName: '',
      lastName: '',
      weight: null,
      height: null,
      weightUnit: 'kg',
      heightUnit: 'cm',
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
      notificationFrequency: 1,
    },
    mode: 'onChange',
    shouldUnregister: false,
  })

  const username = form.watch('username')
  const firstName = form.watch('firstName')
  const lastName = form.watch('lastName')
  const stepIndex = registrationSteps.indexOf(step)

  useEffect(() => {
    if (!user || initialized.current) return

    const initialization = launchFacade.onboarding.initialization(user)
    if (initialization) {
      const values = initialization.values
      if (values.username) form.setValue('username', values.username)
      if (values.firstName) form.setValue('firstName', values.firstName)
      if (values.lastName) form.setValue('lastName', values.lastName)
      if (values.timezone) form.setValue('timezone', values.timezone)
    }
    initialized.current = true
  }, [form, user])

  const quickStart = async (): Promise<RegistrationAdvanceResult> => {
    if (
      step !== 'agreement' ||
      !agreementAccepted ||
      launchFacade.auth.getStartupPlan().kind !== 'local-profile'
    )
      return { kind: 'blocked' }
    const result = registrationFormSchema.safeParse({
      ...form.getValues(),
      weight: null,
      height: null,
      notificationFrequency: 0,
    })
    return result.success ? { kind: 'complete', values: result.data } : { kind: 'blocked' }
  }

  const next = async (): Promise<RegistrationAdvanceResult> => {
    if (!agreementAccepted) return { kind: 'blocked' }
    if (step === 'personal' && !(await form.trigger(['username', 'firstName', 'lastName'])))
      return { kind: 'blocked' }
    if (stepIndex < stepCount - 1) {
      const nextStep = registrationSteps[stepIndex + 1]
      setDirection('forward')
      setStep(nextStep)
      return { kind: 'advanced', step: nextStep }
    }

    const valid = await form.trigger()
    return valid ? { kind: 'complete', values: form.getValues() } : { kind: 'blocked' }
  }

  const back = (): boolean => {
    if (stepIndex === 0) return false
    const previousStep = registrationSteps[stepIndex - 1]
    setDirection('back')
    setStep(previousStep)
    return true
  }

  return {
    step,
    stepIndex,
    stepCount,
    coachAvailable,
    training,
    setTraining,
    restSeconds,
    setRestSeconds,
    showRir,
    setShowRir,
    direction,
    agreementAccepted,
    setAgreementAccepted,
    values: { username, firstName, lastName },
    errors: form.formState.errors,
    setUsername: (value: string) =>
      form.setValue('username', value, { shouldDirty: true, shouldValidate: true }),
    setFirstName: (value: string) =>
      form.setValue('firstName', value, { shouldDirty: true, shouldValidate: true }),
    setLastName: (value: string) =>
      form.setValue('lastName', value, { shouldDirty: true, shouldValidate: true }),
    quickStart,
    next,
    back,
  }
}
