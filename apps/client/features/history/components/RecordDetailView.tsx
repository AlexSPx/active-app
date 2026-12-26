import { displayLoad } from '../../../utils/load'
import { useSettingsStore } from '../../settings/stores/settingsStore'
import { Fragment, type ReactNode } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'
import { useTabContentInset } from '../../../navigation/TabContentInset'
import { Button, UiText } from '../../../components/ui/Controls'
import { CadenceOverlay } from '../../../components/ui/CadenceOverlay'
import { LoadingSpinner } from '../../../components/ui/LoadingSpinner'
import {
  computeVolumeForRecord,
  countSetsForRecord,
  formatSeconds,
  isCardioExerciseRecord,
} from '../../../utils/workoutUtils'
import { parseServerUtcDate } from '../../../utils/date'
import { launchFacade } from '../../launch/launchFacade'
import type { WorkoutRecord, WorkoutRecordExercise } from '../../../types/api'
import { RecordBadge } from './RecordBadge'
import { recordDurationSeconds } from './record'

type Props = {
  record: WorkoutRecord | undefined
  loading: boolean
  error: string | null
  onRetry: () => Promise<void>
  deleting: boolean
  deleteError: string | null
  confirmationOpen: boolean
  onOpenConfirmation: () => void
  onCancelConfirmation: () => void
  onConfirmDelete: () => Promise<boolean>
}

function ErrorState({
  title,
  message,
  onRetry,
}: {
  title: string
  message: string
  onRetry: () => Promise<void>
}) {
  return (
    <View className="flex-1 items-start justify-center gap-field bg-background p-page">
      <UiText textRole="cardTitle" accessibilityRole="header">
        {title}
      </UiText>
      <UiText textRole="bodyMuted" accessibilityRole="alert">
        {message}
      </UiText>
      <Button variant="secondary" accessibilityLabel="Try again" onPress={() => void onRetry()}>
        Try again
      </Button>
    </View>
  )
}

function SummaryMetric({
  label,
  divider = false,
  value,
}: {
  label: string
  divider?: boolean
  value: string
}) {
  return (
    <View
      className="min-w-0 flex-1 items-center gap-compact border-divider px-compact"
      style={divider && { borderRightWidth: 1 }}
    >
      <UiText
        textRole="cardTitle"
        tabular
        style={{ fontSize: 19, lineHeight: 24, textAlign: 'center' }}
        selectable
      >
        {value}
      </UiText>
      <UiText textRole="meta" className="text-center">
        {label}
      </UiText>
    </View>
  )
}

function RecordTableCell({ header = false, children }: { header?: boolean; children: ReactNode }) {
  return (
    <View style={styles.cell}>
      <UiText
        textRole={header ? 'meta' : 'body'}
        tabular
        className="text-center"
        style={header ? styles.columnLabel : styles.cellText}
        selectable={!header}
      >
        {children}
      </UiText>
    </View>
  )
}

function recordBlocks(exercises: WorkoutRecordExercise[]) {
  const blocks: WorkoutRecordExercise[][] = []
  for (const exercise of exercises) {
    const last = blocks[blocks.length - 1]
    if (exercise.superset && last?.[0].superset?.letter === exercise.superset.letter) {
      last.push(exercise)
    } else blocks.push([exercise])
  }
  return blocks
}

type RecordedExerciseProps = { exercise: WorkoutRecordExercise; unit: 'kg' | 'lb' }

function RecordedExerciseHeader({ exercise, unit }: RecordedExerciseProps) {
  const achievements = launchFacade.training.getExerciseAchievements(exercise)
  const oneRm = achievements.some((achievement) => achievement.type === '1RM')
  const volumePr = achievements.some((achievement) => achievement.type === 'VOLUME')

  return (
    <View>
      <View className="flex-row items-center gap-field">
        {exercise.superset && (
          <UiText
            textRole="captionEmphasis"
            accessibilityLabel={`Superset ${exercise.superset.letter}, exercise ${exercise.superset.position}`}
          >
            {exercise.superset.letter}
            {exercise.superset.position}
          </UiText>
        )}
        <UiText
          className="flex-1"
          textRole="captionEmphasis"
          style={{ fontSize: 15, lineHeight: 21 }}
          accessibilityRole="header"
          selectable
        >
          {exercise.exerciseName}
        </UiText>
        {(oneRm || volumePr) && <RecordBadge />}
      </View>
      {(oneRm || volumePr) && (
        <View className="gap-compact pt-field">
          {oneRm && (
            <UiText textRole="captionEmphasis">
              Est. 1RM record ·{' '}
              {displayLoad(exercise.achievedOneRmValue ?? 0, unit).toLocaleString()} {unit}
            </UiText>
          )}
          {volumePr && (
            <UiText textRole="captionEmphasis">
              Volume record ·{' '}
              {displayLoad(exercise.achievedTotalVolumeValue ?? 0, unit, 0).toLocaleString()} {unit}
              ·reps
            </UiText>
          )}
        </View>
      )}
      {!!exercise.notes && (
        <UiText textRole="bodyMuted" selectable>
          {exercise.notes}
        </UiText>
      )}
    </View>
  )
}

function RecordedExercise({ exercise, unit }: RecordedExerciseProps) {
  const cardio = isCardioExerciseRecord(exercise)
  const values = cardio ? (exercise.durationSeconds ?? []) : exercise.reps
  return (
    <View>
      <RecordedExerciseHeader exercise={exercise} unit={unit} />
      <View style={[styles.row, styles.tableHeader]}>
        <RecordTableCell header>
          {cardio ? 'Interval' : exercise.superset ? 'Round' : 'Set'}
        </RecordTableCell>
        {!cardio && <RecordTableCell header>{unit}</RecordTableCell>}
        <RecordTableCell header>{cardio ? 'Duration' : 'Reps'}</RecordTableCell>
        {!cardio && <RecordTableCell header>RIR</RecordTableCell>}
      </View>
      {values.map((value, rowIndex) => (
        <RecordedSet
          key={rowIndex}
          exercise={exercise}
          cardio={cardio}
          unit={unit}
          value={value}
          rowIndex={rowIndex}
        />
      ))}
      {!values.length && <UiText textRole="bodyMuted">No recorded sets.</UiText>}
    </View>
  )
}

function RecordedSet({
  exercise,
  cardio,
  unit,
  value,
  rowIndex,
}: RecordedExerciseProps & {
  cardio: boolean
  value: number
  rowIndex: number
}) {
  const staged = cardio
    ? undefined
    : exercise.stagedSets?.find((set) => set.setIndex === rowIndex && set.technique === 'drop-set')
  return (
    <Fragment key={rowIndex}>
      <View className="border-divider" style={[styles.row, styles.tableRow]}>
        <RecordTableCell>{exercise.superset?.rounds[rowIndex] ?? rowIndex + 1}</RecordTableCell>
        {!cardio && (
          <RecordTableCell>
            {displayLoad(exercise.weight?.[rowIndex] ?? 0, unit).toLocaleString()}
          </RecordTableCell>
        )}
        <RecordTableCell>
          {cardio ? formatSeconds(value) : value}
          {!cardio && exercise.warmupSetIndices?.includes(rowIndex) && ' · Warm-up'}
          {staged && ' · Drop set'}
          {!cardio && exercise.amrapSetIndices?.includes(rowIndex) && ' · AMRAP'}
        </RecordTableCell>
        {!cardio && <RecordTableCell>{exercise.rir?.[rowIndex] ?? '—'}</RecordTableCell>}
      </View>
      {staged?.efforts.map((effort, effortIndex) => (
        <View key={effortIndex} className="border-divider" style={[styles.row, styles.tableRow]}>
          <RecordTableCell>↳ {effortIndex + 1}</RecordTableCell>
          <RecordTableCell>{displayLoad(effort.weight, unit).toLocaleString()}</RecordTableCell>
          <RecordTableCell>
            {effort.reps}
            {effort.restSeconds != null && ` · ${formatSeconds(effort.restSeconds)} rest`}
          </RecordTableCell>
          <RecordTableCell>—</RecordTableCell>
        </View>
      ))}
    </Fragment>
  )
}

export function RecordDetailView({
  record,
  loading,
  error,
  onRetry,
  deleting,
  deleteError,
  confirmationOpen,
  onOpenConfirmation,
  onCancelConfirmation,
  onConfirmDelete,
}: Props) {
  const unit = useSettingsStore((s) => s.bodyWeightUnit)
  const bottomInset = useTabContentInset()
  if (loading && !record) {
    return (
      <View className="flex-1 items-center justify-center gap-field bg-background">
        <LoadingSpinner />
        <UiText textRole="bodyMuted">Loading record…</UiText>
      </View>
    )
  }
  if (error && !record) {
    return <ErrorState title="Failed to load record" message={error} onRetry={onRetry} />
  }
  if (!record) {
    return (
      <View className="flex-1 items-start justify-center gap-field bg-background p-page">
        <UiText textRole="cardTitle" accessibilityRole="header">
          Record not found
        </UiText>
        <UiText textRole="bodyMuted">
          {launchFacade.auth.getStartupPlan().kind === 'local-profile'
            ? 'This workout is no longer on this device. Check your training backup.'
            : 'It may have been deleted or not yet synced.'}
        </UiText>
      </View>
    )
  }

  const date = parseServerUtcDate(record.createdAt)
  const totalSets = countSetsForRecord(record)
  const strengthSets = record.exerciseRecords.reduce(
    (sum, exercise) => sum + (exercise.reps?.length || 0),
    0
  )
  const intervals = totalSets - strengthSets
  const totalVolume = computeVolumeForRecord(record)
  const duration = recordDurationSeconds(record)

  return (
    <View className="flex-1 bg-background">
      <ScrollView
        className="flex-1"
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingBottom: bottomInset }}
        showsVerticalScrollIndicator={false}
      >
        <View className="w-full max-w-3xl self-center px-page pb-section" style={styles.content}>
          {!!error && (
            <View className="gap-compact rounded-control border border-divider bg-raised p-field">
              <UiText textRole="bodyMuted" accessibilityRole="alert">
                Could not refresh this record: {error}
              </UiText>
              <Button
                variant="secondary"
                accessibilityLabel="Try again"
                onPress={() => void onRetry()}
                className="self-start"
              >
                Try again
              </Button>
            </View>
          )}
          <UiText textRole="meta" selectable>
            {date.toLocaleDateString([], {
              day: 'numeric',
              month: 'long',
              year: 'numeric',
            })}
          </UiText>
          <UiText textRole="screenTitle" style={styles.title} selectable>
            {record.workoutTitle}
          </UiText>
          <View className="flex-row" style={styles.summary}>
            <SummaryMetric
              divider
              label={intervals > 0 ? 'Intervals (min)' : 'Duration'}
              value={duration > 0 ? `${Math.round(duration / 60)}${intervals > 0 ? '' : 'm'}` : '—'}
            />
            <SummaryMetric
              divider
              label={strengthSets > 0 ? (intervals > 0 ? 'Sets / intervals' : 'Sets') : 'Intervals'}
              value={
                strengthSets > 0
                  ? intervals > 0
                    ? `${strengthSets} / ${intervals}`
                    : `${strengthSets}`
                  : `${intervals}`
              }
            />
            <SummaryMetric
              label={`Volume (${unit}·reps)`}
              value={strengthSets > 0 ? displayLoad(totalVolume, unit, 0).toLocaleString() : '—'}
            />
          </View>

          <View style={styles.exerciseList}>
            {recordBlocks(record.exerciseRecords).map((items, index) => (
              <View key={index} style={styles.pair}>
                {items.length > 1 && (
                  <View
                    aria-hidden
                    className="absolute inset-y-0 -left-[10px] w-[2px] rounded-full bg-accent opacity-50"
                  />
                )}
                {items.map((exercise, member) => (
                  <RecordedExercise key={member} exercise={exercise} unit={unit} />
                ))}
              </View>
            ))}
          </View>

          {!!record.notes && (
            <View className="gap-field pt-section">
              <UiText textRole="bodyEmphasis" accessibilityRole="header">
                Session notes
              </UiText>
              <UiText textRole="bodyMuted" selectable>
                {record.notes}
              </UiText>
            </View>
          )}
        </View>
      </ScrollView>
      <CadenceOverlay
        open={confirmationOpen}
        onOpenChange={(open) => {
          if (!open) onCancelConfirmation()
        }}
        title="Delete this record?"
        dismissible={!deleting}
      >
        <UiText textRole="bodyMuted">
          {record.workoutTitle} · {date.toLocaleDateString([], { day: 'numeric', month: 'long' })}.
          Its recorded values and notes will be removed.
        </UiText>
        {!!deleteError && (
          <UiText textRole="bodyDestructive" accessibilityRole="alert">
            {deleteError}
          </UiText>
        )}
        <Button
          variant="surface"
          loading={deleting}
          disabled={deleting}
          accessibilityLabel="Confirm delete record"
          onPress={() => void onConfirmDelete()}
        >
          <UiText textRole="bodyDestructive">{deleting ? 'Deleting…' : 'Delete record'}</UiText>
        </Button>
        <Button
          variant="secondary"
          disabled={deleting}
          accessibilityLabel="Keep record"
          onPress={onCancelConfirmation}
        >
          Keep record
        </Button>
      </CadenceOverlay>
    </View>
  )
}

const styles = StyleSheet.create({
  content: { paddingTop: 10 },
  title: { marginTop: 4 },
  summary: { marginVertical: 18 },
  exerciseList: { gap: 18 },
  pair: { gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 29 },
  tableHeader: { marginTop: 4 },
  tableRow: { borderTopWidth: 1, paddingVertical: 4 },
  cell: { flex: 1, paddingHorizontal: 2 },
  columnLabel: { fontSize: 11, lineHeight: 16 },
  cellText: { fontSize: 13, lineHeight: 19 },
})
