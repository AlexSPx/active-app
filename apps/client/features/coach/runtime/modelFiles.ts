import type { CoachArtifactManifest } from './modelManifest'

const unavailable = {
  kind: 'failure',
  code: 'unavailable',
  message: 'Model files are unavailable on this platform.',
} as const
export async function getVerifiedModel(
  _model: CoachArtifactManifest,
  _signal?: AbortSignal,
  _onProgress?: (bytes: number, total: number) => void
) {
  return unavailable
}
export async function downloadCoachModel(
  _model: CoachArtifactManifest,
  _options?: {
    signal?: AbortSignal
    onProgress?: (phase: 'download' | 'verify', bytes: number, total: number) => void
  }
) {
  return unavailable
}
export function deleteCoachModel(_model: CoachArtifactManifest): void {}
export function pruneUnusedCoachModels(_keep: readonly CoachArtifactManifest[]): number {
  return 0
}
