export function progressionDecision(
  completed: number[],
  low: number,
  high: number,
  reserve: number | null,
  current: number,
  next: number | null
) {
  const lowest = Math.min(...completed)
  if (lowest < low) return 'below_target'
  if (reserve === null) return 'need_effort'
  if (reserve < 2) return 'too_hard'
  if (lowest < high) return 'add_rep'
  if (next === null || next <= current) return 'need_weight'
  return next / current <= 1.15 + 1e-9 ? 'increase' : 'large_jump'
}
