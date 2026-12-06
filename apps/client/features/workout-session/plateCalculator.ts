export const BAR_WEIGHTS = [20, 15, 10, 5]
export const PLATE_WEIGHTS = [25, 20, 15, 10, 5, 2.5, 1.25]
export const MAX_WEIGHT = 1000

const lightestPlate = 1.25
const pairIncrement = 2 * lightestPlate

export function calculatePlateLoads(target: number, bar: number, sizes: readonly number[]) {
  if (!Number.isFinite(target) || target < 0 || target > MAX_WEIGHT) return []

  // Each step represents the combined weight of the lightest plate on both sides.
  const limit = Math.floor((MAX_WEIGHT - bar) / pairIncrement)
  const loads: (number[] | undefined)[] = [[]]
  for (let step = 1; step <= limit; step++) {
    for (const plate of sizes) {
      const previous = loads[step - plate / lightestPlate]
      const current = loads[step]
      if (previous && (!current || previous.length < current.length - 1)) {
        loads[step] = [...previous, plate]
      }
    }
  }

  const exactStep = (target - bar) / pairIncrement
  const toLoad = (step: number) => ({
    total: bar + step * pairIncrement,
    plates: [...(loads[step] ?? [])].sort((a, b) => b - a),
  })
  if (Number.isInteger(exactStep) && loads[exactStep]) return [toLoad(exactStep)]

  let lower = Math.floor(exactStep)
  while (lower >= 0 && !loads[lower]) lower--
  let upper = Math.max(0, Math.ceil(exactStep))
  while (upper <= limit && !loads[upper]) upper++
  return [...(lower >= 0 ? [toLoad(lower)] : []), ...(upper <= limit ? [toLoad(upper)] : [])]
}
