import { getMaterialColors, isDynamicColorAvailable } from '@expo/ui/jetpack-compose'
import type { AppearanceMode } from './palettes'

export const supportsSystemMaterialColors = isDynamicColorAvailable

export function getSystemMaterialColors(mode: AppearanceMode) {
  return supportsSystemMaterialColors ? getMaterialColors({ scheme: mode }) : undefined
}
