import {
  argbFromHex,
  Hct,
  hexFromArgb,
  SchemeContent,
  SchemeExpressive,
  SchemeFidelity,
  SchemeFruitSalad,
  SchemeMonochrome,
  SchemeNeutral,
  SchemeRainbow,
  SchemeTonalSpot,
  SchemeVibrant,
} from '@material/material-color-utilities'
import type { MaterialColors } from '@expo/ui/jetpack-compose'
import { getSystemMaterialColors } from './systemColors'

const variants = {
  'tonal-spot': { label: 'Tonal Spot', scheme: SchemeTonalSpot },
  vibrant: { label: 'Vibrant', scheme: SchemeVibrant },
  expressive: { label: 'Expressive', scheme: SchemeExpressive },
  'fruit-salad': { label: 'Fruit Salad', scheme: SchemeFruitSalad },
  rainbow: { label: 'Rainbow', scheme: SchemeRainbow },
  fidelity: { label: 'Fidelity', scheme: SchemeFidelity },
  content: { label: 'Content', scheme: SchemeContent },
  neutral: { label: 'Neutral', scheme: SchemeNeutral },
  monochrome: { label: 'Monochrome', scheme: SchemeMonochrome },
}

type MaterialVariant = keyof typeof variants
export type ColorSchemePreference = 'cadence' | 'device' | MaterialVariant
export type AppearanceMode = 'light' | 'dark'

const seed = Hct.fromInt(argbFromHex('#7542D8'))

const colorRoles = {
  '--color-background': 'surface',
  '--color-foreground': 'onSurface',
  '--color-muted': 'onSurfaceVariant',
  '--color-surface': 'surfaceContainer',
  '--color-raised': 'surfaceContainerHigh',
  '--color-divider': 'outlineVariant',
  '--color-accent': 'primary',
  '--color-on-accent': 'onPrimary',
  '--color-secondary-container': 'secondaryContainer',
  '--color-on-secondary-container': 'onSecondaryContainer',
  '--color-navigation': 'surfaceContainer',
  '--color-featured': 'tertiaryContainer',
  '--color-on-featured': 'onTertiaryContainer',
  '--color-featured-muted': 'onTertiaryContainer',
  '--color-featured-divider': 'outlineVariant',
  '--color-destructive': 'error',
} as const satisfies Record<string, keyof MaterialColors>

export const materialVariants = Object.keys(variants)
  .filter(isMaterialVariant)
  .map((value) => ({
    value,
    label: variants[value].label,
  }))

function isMaterialVariant(value: unknown): value is MaterialVariant {
  return typeof value === 'string' && Object.hasOwn(variants, value)
}

export function parseColorSchemePreference(value: unknown): ColorSchemePreference {
  return value === 'device' || isMaterialVariant(value) ? value : 'cadence'
}

const materialThemeCache = new Map<string, Record<string, string>>()

export function getMaterialThemeColors(
  scheme: Exclude<ColorSchemePreference, 'cadence'>,
  mode: AppearanceMode
): Record<string, string> {
  if (scheme !== 'device') {
    const key = `${scheme}:${mode}`
    const cached = materialThemeCache.get(key)
    if (cached) return cached
    const Scheme = variants[scheme].scheme
    const generated = new Scheme(seed, mode === 'dark', 0)
    const colors = Object.fromEntries(
      Object.entries(colorRoles).map(([token, role]) => [token, hexFromArgb(generated[role])])
    )
    materialThemeCache.set(key, colors)
    return colors
  }

  const device = getSystemMaterialColors(mode)
  const fallback = getMaterialThemeColors('tonal-spot', mode)
  if (!device) return fallback
  return Object.fromEntries(
    Object.entries(colorRoles).map(([token, role]) => [token, device[role] ?? fallback[token]])
  )
}

export function getCadenceSwatches(mode: AppearanceMode) {
  return mode === 'dark' ? ['#e3d7ee', '#435675', '#382b42'] : ['#624572', '#d3ddf2', '#f0e9f5']
}
