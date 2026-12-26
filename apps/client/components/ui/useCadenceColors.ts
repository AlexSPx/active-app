import { useCSSVariable } from 'uniwind'

const COLOR_VARIABLES: string[] = [
  '--color-background',
  '--color-foreground',
  '--color-muted',
  '--color-divider',
  '--color-accent',
  '--color-on-accent',
  '--color-on-secondary-container',
  '--color-featured',
  '--color-on-featured',
  '--color-featured-muted',
  '--color-featured-divider',
  '--color-on-session-complete',
  '--color-trend',
  '--color-destructive',
] as const

type CadenceHexColor = `#${string}`

export type CadenceColors = {
  background: CadenceHexColor
  foreground: CadenceHexColor
  muted: CadenceHexColor
  divider: CadenceHexColor
  accent: CadenceHexColor
  onAccent: CadenceHexColor
  onSecondaryContainer: CadenceHexColor
  featured: CadenceHexColor
  onFeatured: CadenceHexColor
  featuredMuted: CadenceHexColor
  featuredDivider: CadenceHexColor
  onSessionComplete: CadenceHexColor
  trend: CadenceHexColor
  destructive: CadenceHexColor
}

/** Read the active Cadence CSS theme for third-party components that need JS colors. */
export function useCadenceColors(): CadenceColors {
  const [
    background,
    foreground,
    muted,
    divider,
    accent,
    onAccent,
    onSecondaryContainer,
    featured,
    onFeatured,
    featuredMuted,
    featuredDivider,
    onSessionComplete,
    trend,
    destructive,
  ] = useCSSVariable(COLOR_VARIABLES) as [
    CadenceHexColor,
    CadenceHexColor,
    CadenceHexColor,
    CadenceHexColor,
    CadenceHexColor,
    CadenceHexColor,
    CadenceHexColor,
    CadenceHexColor,
    CadenceHexColor,
    CadenceHexColor,
    CadenceHexColor,
    CadenceHexColor,
    CadenceHexColor,
    CadenceHexColor,
  ]

  return {
    background,
    foreground,
    muted,
    divider,
    accent,
    onAccent,
    onSecondaryContainer,
    featured,
    onFeatured,
    featuredMuted,
    featuredDivider,
    onSessionComplete,
    trend,
    destructive,
  }
}
