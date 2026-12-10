import React, { memo, useCallback, useDeferredValue, useMemo, useState } from 'react'
import { View } from 'react-native'
import { FlashList } from '@shopify/flash-list'
import { CadenceOverlay } from './ui/CadenceOverlay'
import { Button, TextField, UiText } from './ui/Controls'
import { Check, ChevronDown } from './ui/icons'
import { useCadenceColors } from './ui/useCadenceColors'
import { timeZonesNames } from '@vvo/tzdb'
import { useSettingsStore, useUpdateUser } from '../features/settings'

interface TimeZoneSelectorProps {
  value?: string
  onValueChange?: (tz: string) => void
  inline?: boolean
}

type TimeZoneEntry = {
  zone: string
  label: string
  searchKey: string
}

const zoneName = (zone: string) => zone.replace(/_/g, ' ').replace(/\//g, ' / ')

const TIME_ZONES: TimeZoneEntry[] = timeZonesNames.map((zone) => {
  const label = zoneName(zone)
  return {
    zone,
    label,
    searchKey: `${label.toLowerCase()} ${zone.toLowerCase()}`,
  }
})

const zoneOffsetCache = new Map<string, string>()
let zoneOffsetCacheHour = -1

function zoneOffset(zone: string) {
  const hour = Math.floor(Date.now() / 3_600_000)
  if (hour !== zoneOffsetCacheHour) {
    zoneOffsetCache.clear()
    zoneOffsetCacheHour = hour
  }
  const cached = zoneOffsetCache.get(zone)
  if (cached !== undefined) return cached

  let offset = 'Offset unavailable'
  try {
    offset =
      new Intl.DateTimeFormat('en', { timeZone: zone, timeZoneName: 'longOffset' })
        .formatToParts(new Date())
        .find((part) => part.type === 'timeZoneName')
        ?.value.replace('GMT', 'UTC') ?? 'Offset unavailable'
  } catch {}
  zoneOffsetCache.set(zone, offset)
  return offset
}

function ZoneSeparator() {
  return <View className="h-field" />
}

function EmptyZones() {
  return <UiText textRole="bodyMuted">No matching time zones. Try a city or region.</UiText>
}

const TimeZoneRow = memo(function TimeZoneRow({
  item,
  selected,
  disabled,
  onAccentColor,
  onSelect,
}: {
  item: TimeZoneEntry
  selected: boolean
  disabled: boolean
  onAccentColor: string
  onSelect: (zone: string) => void
}) {
  return (
    <Button
      variant={selected ? 'selected' : 'ghost'}
      density="compact"
      className="w-full justify-start"
      disabled={disabled}
      accessibilityRole="radio"
      accessibilityLabel={item.label}
      accessibilityState={{ checked: selected }}
      onPress={() => onSelect(item.zone)}
    >
      <View className="w-full flex-row items-center gap-field">
        <View
          className={`h-8 w-8 items-center justify-center rounded-full border ${selected ? 'border-accent bg-accent' : 'border-divider bg-surface'}`}
          accessible={false}
        >
          {selected && <Check size={16} color={onAccentColor} aria-hidden />}
        </View>
        <View className="flex-1 gap-compact">
          <UiText textRole="bodyEmphasis">{item.label}</UiText>
          <UiText textRole="caption">{zoneOffset(item.zone)}</UiText>
        </View>
        {selected && <UiText textRole="captionEmphasis">Selected</UiText>}
      </View>
    </Button>
  )
})

const keyExtractor = (item: TimeZoneEntry) => item.zone

export default function TimeZoneSelector({
  value,
  onValueChange,
  inline = false,
}: TimeZoneSelectorProps) {
  const timeZone = useSettingsStore((state) => state.timeZone)
  const { updateUserProfile, isUpdating, error } = useUpdateUser()
  const colors = useCadenceColors()
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')
  const deferredSearch = useDeferredValue(search)
  const current = value ?? timeZone
  const showChoices = inline || open

  let currentTime = 'unavailable'
  try {
    currentTime = new Intl.DateTimeFormat('en-GB', {
      timeZone: current,
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date())
  } catch {}

  const zones = useMemo(() => {
    if (!showChoices) return []
    const query = deferredSearch.trim().toLowerCase().replace(/_/g, ' ')
    if (!query) return TIME_ZONES
    return TIME_ZONES.filter((entry) => entry.searchKey.includes(query))
  }, [showChoices, deferredSearch])

  const select = useCallback(
    async (zone: string) => {
      if (onValueChange) onValueChange(zone)
      else {
        const user = await updateUserProfile({ timezone: zone })
        if (!user) return
      }
      setOpen(false)
      setSearch('')
    },
    [onValueChange, updateUserProfile]
  )

  const renderZone = useCallback(
    ({ item }: { item: TimeZoneEntry }) => (
      <TimeZoneRow
        item={item}
        selected={current === item.zone}
        disabled={isUpdating}
        onAccentColor={colors.onAccent}
        onSelect={select}
      />
    ),
    [current, isUpdating, colors.onAccent, select]
  )

  const listExtraData = useMemo(
    () => ({ current, isUpdating, onAccent: colors.onAccent }),
    [current, isUpdating, colors.onAccent]
  )

  const choicesList = showChoices ? (
    <View className={inline ? 'gap-field' : 'flex-1 gap-field'}>
      <TextField
        id="time-zone-search"
        accessibilityLabel="Search time zones"
        placeholder="City or region"
        value={search}
        onChangeText={setSearch}
        autoCapitalize="none"
        autoCorrect={false}
      />
      <View className={inline ? 'h-96' : 'flex-1'}>
        <FlashList
          data={zones}
          renderItem={renderZone}
          keyExtractor={keyExtractor}
          extraData={listExtraData}
          ItemSeparatorComponent={ZoneSeparator}
          ListEmptyComponent={EmptyZones}
          keyboardShouldPersistTaps="handled"
          nestedScrollEnabled={inline}
          contentContainerStyle={inline ? undefined : { paddingBottom: 24 }}
        />
      </View>
    </View>
  ) : null

  return (
    <View className="gap-section">
      <View className="gap-compact">
        <UiText textRole="bodyEmphasis">{zoneName(current)}</UiText>
        <UiText textRole="caption">
          {zoneOffset(current)} · Local time {currentTime}
        </UiText>
      </View>
      {!!error && (
        <UiText textRole="captionDestructive" accessibilityLiveRegion="polite">
          {error}
        </UiText>
      )}
      {inline ? (
        <>
          <View className="gap-field">
            <UiText textRole="bodyEmphasis">Search time zones</UiText>
            {choicesList}
          </View>
          <UiText textRole="caption">Changes apply automatically.</UiText>
        </>
      ) : (
        <>
          <Button
            variant="surface"
            className="w-full"
            accessibilityLabel={`Choose time zone, ${zoneName(current)}`}
            onPress={() => setOpen(true)}
          >
            <View className="w-full flex-row items-center justify-between gap-field">
              <UiText textRole="bodyEmphasis" className="flex-1">
                {zoneName(current)}
              </UiText>
              <ChevronDown size={20} color={colors.muted} />
            </View>
          </Button>
          <CadenceOverlay
            open={open}
            onOpenChange={(next) => {
              setOpen(next)
              if (!next) setSearch('')
            }}
            snapPoints={[85]}
            title="Time zone"
            dismissible={!isUpdating}
          >
            <View className="flex-1 gap-field">
              <Button
                variant="ghost"
                density="compact"
                className="self-end"
                disabled={isUpdating}
                onPress={() => {
                  setOpen(false)
                  setSearch('')
                }}
              >
                Cancel
              </Button>
              {choicesList}
            </View>
          </CadenceOverlay>
        </>
      )}
    </View>
  )
}
