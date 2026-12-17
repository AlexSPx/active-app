export type LoadUnit = 'kg' | 'lb'
const KG_PER_LB = 0.45359237
/** Presentation only. Never write the rounded number back until the user edits it. */
export function displayLoad(kg: number, unit: LoadUnit, precision = 2) {
  return Number((unit === 'lb' ? kg / KG_PER_LB : kg).toFixed(precision))
}
export function canonicalLoad(value: number | null, unit: LoadUnit) {
  return value == null || unit === 'kg' ? value : value * KG_PER_LB
}
export function unitName(unit: LoadUnit) {
  return unit === 'kg' ? 'kilograms' : 'pounds'
}
