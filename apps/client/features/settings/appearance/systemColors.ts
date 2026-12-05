import type { MaterialColors } from '@expo/ui/jetpack-compose'
import type { AppearanceMode } from './palettes'

export const supportsSystemMaterialColors = false

export function getSystemMaterialColors(_mode: AppearanceMode): MaterialColors | undefined {
  return undefined
}
