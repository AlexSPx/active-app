/** Resolve visual states the same way for strength, drop sets, and cardio. */
export function sessionSetAppearance(completed: boolean, isNext: boolean) {
  if (completed) return { background: 'bg-session-complete', highlighted: false }
  if (isNext) return { background: 'bg-raised', highlighted: true }
  return { background: 'bg-background', highlighted: false }
}
