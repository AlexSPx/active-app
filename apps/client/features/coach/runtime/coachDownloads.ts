import {
  activeCoachModel as model,
  getGeneralDevModelFiles,
  getProgressionModelFiles,
  progressionOnly,
} from './modelManifest'

const progressionFiles = getProgressionModelFiles(
  progressionOnly
    ? process.env.EXPO_PUBLIC_COACH_PROGRESSION_LOCAL_BASE_URL
    : process.env.EXPO_PUBLIC_COACH_PROGRESSION_BASE_URL,
  progressionOnly
    ? process.env.EXPO_PUBLIC_COACH_PROGRESSION_LOCAL_ADAPTER_URL
    : process.env.EXPO_PUBLIC_COACH_PROGRESSION_ADAPTER_URL
)
const generalDev = getGeneralDevModelFiles(process.env.EXPO_PUBLIC_COACH_GENERAL_DEV_ADAPTER_URL)
const generalFiles = progressionOnly
  ? undefined
  : (generalDev ?? { base: model, adapter: undefined })
const manifests = [
  ...new Map(
    [
      generalFiles?.base,
      generalFiles?.adapter,
      progressionFiles?.base,
      progressionFiles?.adapter,
    ].flatMap((file) => (file ? [[file.sha256, file] as const] : []))
  ).values(),
]
const overallBytes = manifests.reduce((total, file) => total + file.byteSize, 0)

export const coachDownloadGB = (overallBytes / 1_000_000_000).toFixed(2)
export { generalFiles, progressionFiles, manifests, overallBytes }
