import { useMemo } from 'react'
import { Pressable, useColorScheme, useWindowDimensions, View } from 'react-native'
import { Check, Play } from '../../components/ui/icons'
import { SettingsPage } from '../../components/settings/SettingsPage'
import { SegmentedSelection, UiText } from '../../components/ui/Controls'
import { useCadenceColors } from '../../components/ui/useCadenceColors'
import { useSettingsStore } from '../../features/settings'
import {
  type ColorSchemePreference,
  getCadenceSwatches,
  getMaterialThemeColors,
  materialVariants,
} from '../../features/settings/appearance/palettes'
import { supportsSystemMaterialColors } from '../../features/settings/appearance/systemColors'

const modes = [
  { label: 'System', value: 'system' },
  { label: 'Light', value: 'light' },
  { label: 'Dark', value: 'dark' },
] as const

const schemes: readonly { label: string; value: ColorSchemePreference }[] = [
  { label: 'Cadence', value: 'cadence' },
  ...(supportsSystemMaterialColors ? [{ label: 'Wallpaper', value: 'device' as const }] : []),
  ...materialVariants,
]

export default function ThemeSettingsScreen() {
  const mode = useSettingsStore((s) => s.theme)
  const setMode = useSettingsStore((s) => s.setTheme)
  const scheme = useSettingsStore((s) => s.colorScheme)
  const setScheme = useSettingsStore((s) => s.setColorScheme)
  const systemMode = useColorScheme()
  const { width, fontScale } = useWindowDimensions()
  const colors = useCadenceColors()
  const activeMode = mode === 'system' ? (systemMode === 'dark' ? 'dark' : 'light') : mode
  const tileWidth = width < 330 || fontScale >= 1.5 ? '100%' : '48%'
  const swatches = useMemo(
    () =>
      schemes.map((option) => {
        if (option.value === 'cadence') return { ...option, colors: getCadenceSwatches(activeMode) }
        const palette = getMaterialThemeColors(option.value, activeMode)
        return {
          ...option,
          colors: [
            palette['--color-accent'],
            palette['--color-secondary-container'],
            palette['--color-surface'],
          ],
        }
      }),
    [activeMode, colors.accent]
  )

  return (
    <SettingsPage title="Appearance">
      <View className="gap-field">
        <UiText accessibilityRole="header" textRole="cardTitle">
          Mode
        </UiText>
        <SegmentedSelection
          value={mode}
          options={modes}
          onValueChange={setMode}
          accessibilityLabel="Appearance mode"
        />
      </View>

      <View className="gap-field">
        <UiText accessibilityRole="header" textRole="cardTitle">
          Preview
        </UiText>
        <View className="gap-field rounded-card bg-surface p-card">
          <UiText textRole="cardTitle">Lower body foundations</UiText>
          <UiText textRole="meta">2 exercises / 6 sets</UiText>
          <UiText textRole="meta">Barbell squat / Barbell lunge</UiText>
          <View className="min-h-touch flex-row items-center justify-center gap-compact rounded-button bg-accent px-field py-field">
            <Play size={18} color={colors.onAccent} aria-hidden />
            <UiText textRole="buttonOnAccent">Start workout</UiText>
          </View>
        </View>
      </View>

      <View className="gap-field">
        <UiText accessibilityRole="header" textRole="cardTitle">
          Color scheme
        </UiText>
        <View
          accessibilityRole="radiogroup"
          accessibilityLabel="Color scheme"
          className="flex-row flex-wrap justify-between gap-y-field"
        >
          {swatches.map((option) => {
            const selected = scheme === option.value
            return (
              <Pressable
                key={option.value}
                style={{ width: tileWidth }}
                className={`min-h-action gap-field rounded-card border bg-surface p-field active:opacity-80 focus:border-accent ${selected ? 'border-accent' : 'border-divider'}`}
                accessibilityRole="radio"
                accessibilityLabel={option.label}
                accessibilityState={{ checked: selected }}
                onPress={() => setScheme(option.value)}
              >
                <View className="flex-row items-center justify-between gap-field">
                  <View
                    className="h-6 w-[76px] flex-row overflow-hidden rounded-full border border-divider"
                    aria-hidden
                  >
                    {option.colors.map((color, index) => (
                      <View
                        key={index}
                        style={{ backgroundColor: color }}
                        className={index === 0 ? 'flex-[2]' : 'flex-1'}
                      />
                    ))}
                  </View>
                  {selected && <Check size={18} color={colors.accent} aria-hidden />}
                </View>
                <UiText textRole="bodyEmphasis">{option.label}</UiText>
              </Pressable>
            )
          })}
        </View>
      </View>
    </SettingsPage>
  )
}
