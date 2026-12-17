// Device artwork is stored in the local template, not the strict server request DTO.
export const workoutBannerIds = ['plates', 'kettlebell', 'none'] as const
export type WorkoutBannerId = (typeof workoutBannerIds)[number]

// Workouts saved before banners existed get the original hero without rewriting the row.
export function workoutBanner(value?: unknown): WorkoutBannerId {
  return workoutBannerIds.find((id) => id === value) ?? 'plates'
}
