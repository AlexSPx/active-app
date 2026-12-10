import AsyncStorage from '@react-native-async-storage/async-storage'
import { useEffect, useMemo, useState } from 'react'
import { ScrollView, View } from 'react-native'
import { CadenceOverlay } from '../../../components/ui/CadenceOverlay'
import { useCadenceColors } from '../../../components/ui'
import { Button, TextField, UiText } from '../../../components/ui/Controls'
import { Check } from '../../../components/ui/icons'
import { getProfileScope } from '../../../lib/profileScope'
import { BAR_WEIGHTS, calculatePlateLoads, MAX_WEIGHT, PLATE_WEIGHTS } from '../plateCalculator'

interface PlateCalculatorProps {
  exerciseId: string
  weight: number | null
  previousWeight: number | null
  onApply: (weight: number) => void
  onClose: () => void
}

const plateLabel = (plates: readonly number[]) => (plates.length ? plates.join(' + ') : 'None')

const plateHeights = new Map([
  [25, 116],
  [20, 108],
  [15, 96],
  [10, 84],
  [5, 68],
  [2.5, 56],
  [1.25, 46],
])

function BarbellPreview({ bar, plates }: { bar: number; plates: readonly number[] }) {
  const accessibilityLabel = plates.length
    ? `${bar} kg bar with ${plateLabel(plates)} kg of plates on each side, from the center out`
    : `${bar} kg bar with no plates`
  const perSide = plates.reduce((sum, plate) => sum + plate, 0)
  const total = bar + 2 * perSide

  return (
    <View className="overflow-hidden rounded-control bg-raised">
      <View accessible accessibilityRole="image" accessibilityLabel={accessibilityLabel}>
        <ScrollView
          horizontal
          nestedScrollEnabled
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', alignItems: 'center' }}
          className="bg-background"
        >
          <View className="h-[218px] flex-row items-center px-field">
            <View className="h-[14px] w-10 rounded-l-md bg-secondary-container" />
            <View className="h-11 w-1.5 rounded-sm bg-secondary-container" />
            {plates.map((plate, index) => {
              const heavy = plate >= 15
              const medium = plate >= 5
              const fill = heavy
                ? 'bg-accent'
                : medium
                  ? 'bg-secondary-container'
                  : 'bg-raised border border-divider'
              return (
                <View
                  key={index}
                  className={`mx-px items-center justify-center rounded-[4px] ${fill}`}
                  style={{
                    width: plate >= 10 ? 32 : 26,
                    height: plateHeights.get(plate),
                  }}
                >
                  <UiText
                    textRole={
                      heavy ? 'bodyOnAccent' : medium ? 'captionOnSecondary' : 'bodyEmphasis'
                    }
                    numberOfLines={1}
                    adjustsFontSizeToFit
                  >
                    {plate}
                  </UiText>
                </View>
              )
            })}
            <View className="h-[18px] w-[68px] items-center justify-center rounded-r-sm bg-secondary-container">
              <UiText textRole="captionOnSecondary">{bar} kg</UiText>
            </View>
          </View>
        </ScrollView>
      </View>
      <View className="flex-row">
        <View className="flex-1 items-center gap-compact border-r border-divider p-field">
          <UiText textRole="caption">Total weight</UiText>
          <UiText textRole="bodyEmphasis">{total} kg</UiText>
        </View>
        <View className="flex-1 items-center gap-compact p-field">
          <UiText textRole="caption">Plates per side</UiText>
          <UiText textRole="bodyEmphasis">{perSide} kg</UiText>
        </View>
      </View>
    </View>
  )
}

export function PlateCalculator({
  exerciseId,
  weight,
  previousWeight,
  onApply,
  onClose,
}: PlateCalculatorProps) {
  const { onSecondaryContainer } = useCadenceColors()
  const storageKey = `plate-calculator:bar:${encodeURIComponent(getProfileScope().ownerId)}:${exerciseId}`
  const [bar, setBar] = useState(BAR_WEIGHTS[0])
  const [barReady, setBarReady] = useState(false)
  const [mode, setMode] = useState<'target' | 'plates'>('target')
  const [preferredTotal, setPreferredTotal] = useState<number | null>(null)
  const [targetText, setTargetText] = useState(weight == null ? '' : String(weight))
  const [sizes, setSizes] = useState(PLATE_WEIGHTS)
  const [loaded, setLoaded] = useState<number[]>([])
  const target = targetText.trim() ? Number(targetText.trim().replace(',', '.')) : NaN
  const loads = useMemo(() => calculatePlateLoads(target, bar, sizes), [target, bar, sizes])
  const previous = useMemo(
    () =>
      calculatePlateLoads(previousWeight ?? NaN, bar, sizes).find(
        ({ total }) => total === previousWeight
      ),
    [previousWeight, bar, sizes]
  )
  const loadedTotal = bar + 2 * loaded.reduce((sum, plate) => sum + plate, 0)
  const exact = loads.length === 1 && loads[0].total === target
  const load =
    loads.find(({ total }) => total === preferredTotal) ??
    loads.reduce<(typeof loads)[number] | undefined>(
      (closest, next) =>
        !closest || Math.abs(target - next.total) < Math.abs(target - closest.total)
          ? next
          : closest,
      undefined
    )
  const total = mode === 'plates' ? loadedTotal : load?.total
  const shownPlates = mode === 'plates' ? loaded : (load?.plates ?? [])
  const before =
    mode === 'target' && previous && load && load.total < previous.total ? previous.plates : []
  let shared = 0
  while (shared < before.length && before[shared] === shownPlates[shared]) shared++
  const remove = before.slice(shared)
  const add = shownPlates.slice(shared)

  useEffect(() => {
    let active = true
    AsyncStorage.getItem(storageKey)
      .then((saved) => {
        if (active && BAR_WEIGHTS.includes(Number(saved))) setBar(Number(saved))
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setBarReady(true)
      })
    return () => {
      active = false
    }
  }, [storageKey])

  return (
    <CadenceOverlay open onOpenChange={onClose} snapPoints={[96]}>
      <View className="min-h-0 flex-1 gap-compact">
        <UiText accessibilityRole="header" textRole="compactScreenTitle" className="text-center">
          Plate calculator
        </UiText>
        <View
          className="flex-row overflow-hidden rounded-full border border-muted"
          accessibilityRole="radiogroup"
          accessibilityLabel="Calculation mode"
        >
          {(
            [
              { value: 'target', label: 'From total' },
              { value: 'plates', label: 'From plates' },
            ] as const
          ).map(({ value, label }) => {
            const selected = mode === value
            return (
              <Button
                key={value}
                className={`flex-1 rounded-none! ${value === 'plates' ? 'border-l border-muted' : ''}`}
                variant={selected ? 'secondary' : 'ghost'}
                density="compact"
                accessibilityRole="radio"
                accessibilityLabel={label}
                accessibilityState={{ checked: selected }}
                onPress={() => setMode(value)}
              >
                <View className="flex-row items-center gap-compact">
                  {selected && <Check size={16} color={onSecondaryContainer} aria-hidden />}
                  <UiText textRole={selected ? 'captionOnSecondary' : 'bodyEmphasis'}>
                    {label}
                  </UiText>
                </View>
              </Button>
            )
          })}
        </View>
        <ScrollView className="flex-1" keyboardShouldPersistTaps="handled">
          <View className="gap-field pb-field">
            <BarbellPreview bar={bar} plates={shownPlates} />
            {remove.length > 0 && previous && (
              <UiText textRole="caption">
                If loaded as shown for {previous.total} kg, remove{' '}
                {plateLabel([...remove].reverse())} kg per side
                {add.length ? `, then add ${plateLabel(add)} kg per side` : ''}.
              </UiText>
            )}
            {mode === 'target' && (
              <>
                <View className="gap-compact">
                  <UiText textRole="bodyEmphasis">Target weight (kg)</UiText>
                  <TextField
                    accessibilityLabel="Target total weight in kilograms"
                    keyboardType="decimal-pad"
                    placeholder="0"
                    backgroundTone="background"
                    value={targetText}
                    onChangeText={(text) => {
                      setTargetText(text)
                      setPreferredTotal(null)
                    }}
                  />
                </View>
                {!load && (
                  <UiText textRole="caption">Enter a total from 0 to {MAX_WEIGHT} kg.</UiText>
                )}
                {load && !exact && (
                  <View className="gap-compact">
                    <UiText textRole="caption">Nearest loadable weights</UiText>
                    <View className="flex-row gap-compact">
                      {loads.map((option) => (
                        <Button
                          key={option.total}
                          variant={option.total === load.total ? 'selected' : 'surface'}
                          className="rounded-full!"
                          density="compact"
                          accessibilityState={{ selected: option.total === load.total }}
                          onPress={() => setPreferredTotal(option.total)}
                        >
                          {`${option.total} kg`}
                        </Button>
                      ))}
                    </View>
                  </View>
                )}
              </>
            )}
            <View className="gap-compact">
              <UiText textRole="bodyEmphasis">Bar weight</UiText>
              <View className="flex-row flex-wrap gap-compact">
                {BAR_WEIGHTS.map((value) => (
                  <Button
                    key={value}
                    density="compact"
                    variant={bar === value ? 'selected' : 'surface'}
                    accessibilityLabel={`${value} kg bar`}
                    accessibilityState={{ selected: bar === value }}
                    disabled={!barReady}
                    onPress={() => {
                      setBar(value)
                      void AsyncStorage.setItem(storageKey, String(value)).catch(() => undefined)
                    }}
                  >
                    {`${value} kg`}
                  </Button>
                ))}
              </View>
            </View>
            <View className="gap-compact">
              <UiText textRole="bodyEmphasis">
                {mode === 'target' ? 'Available plate sizes (kg)' : 'Add one plate per side'}
              </UiText>
              <View className="flex-row flex-wrap gap-compact">
                {(mode === 'target' ? PLATE_WEIGHTS : sizes).map((plate) => {
                  const available = sizes.includes(plate)
                  return (
                    <Button
                      key={plate}
                      density="compact"
                      variant={mode === 'target' && available ? 'selected' : 'surface'}
                      accessibilityLabel={
                        mode === 'target'
                          ? `${plate} kg plates available`
                          : `Add ${plate} kg per side`
                      }
                      accessibilityState={mode === 'target' ? { selected: available } : undefined}
                      disabled={mode === 'plates' && loadedTotal + 2 * plate > MAX_WEIGHT}
                      onPress={() => {
                        if (mode === 'plates') {
                          setLoaded((current) => [...current, plate])
                        } else {
                          if (available)
                            setLoaded((current) => current.filter((value) => value !== plate))
                          setSizes(
                            PLATE_WEIGHTS.filter((size) =>
                              size === plate ? !available : sizes.includes(size)
                            )
                          )
                        }
                      }}
                    >
                      {mode === 'target' && available ? (
                        <View className="flex-row items-center gap-compact">
                          <Check size={16} color={onSecondaryContainer} aria-hidden />
                          <UiText textRole="captionOnSecondary">{plate}</UiText>
                        </View>
                      ) : mode === 'target' ? (
                        plate
                      ) : (
                        `+${plate}`
                      )}
                    </Button>
                  )
                })}
              </View>
              {mode === 'plates' && loaded.length > 0 && (
                <Button
                  variant="ghost"
                  className="self-start"
                  density="compact"
                  onPress={() => setLoaded((current) => current.slice(0, -1))}
                >
                  Remove last pair
                </Button>
              )}
            </View>
          </View>
        </ScrollView>
        <View className="flex-row gap-compact border-t border-divider pt-compact">
          <Button variant="ghost" className="rounded-full!" onPress={onClose}>
            Cancel
          </Button>
          <Button
            className="flex-1 rounded-full!"
            disabled={!barReady || total == null || total > MAX_WEIGHT}
            onPress={() => {
              if (total != null) onApply(total)
            }}
          >
            {total == null ? 'Use weight' : `Use ${total} kg`}
          </Button>
        </View>
      </View>
    </CadenceOverlay>
  )
}
