import { View } from 'react-native'
import { Button, UiText } from '../../../components/ui/Controls'
import { CadenceOverlay } from '../../../components/ui/CadenceOverlay'
import { LoadingSpinner } from '../../../components/ui/LoadingSpinner'
import { ErrorDisplay } from '../../../components/ui/ErrorDisplay'
import { Plus } from '../../../components/ui/icons'
import { useCadenceColors } from '../../../components/ui/useCadenceColors'
import { WorkoutList } from './WorkoutList'
import type { useWorkoutLibrary } from '../hooks/useWorkoutLibrary'

export function WorkoutLibraryView({
  tabs,
  workouts,
  loading,
  error,
  refetch,
  refreshing,
  refresh,
  startWorkout,
  running,
  runningWorkoutId,
  resumeWorkout,
  deleting,
  deleteError,
  confirmOpen,
  focusId,
  cancelDelete,
  confirmDelete,
  handleDeleteWorkout,
  handleEditWorkout,
  navigateToNewWorkout,
  openWorkout,
}: ReturnType<typeof useWorkoutLibrary> & { tabs?: React.ReactNode }) {
  const colors = useCadenceColors()
  if (loading && !workouts.length) {
    return (
      <View className="flex-1 items-center justify-center gap-field bg-background p-page">
        {tabs}
        <LoadingSpinner />
        <UiText textRole="bodyMuted">Loading workouts…</UiText>
      </View>
    )
  }
  if (error) {
    return (
      <View className="flex-1 items-center justify-center gap-field bg-background p-page">
        {tabs}
        <ErrorDisplay message={error} />
        <Button onPress={refetch}>Try Again</Button>
      </View>
    )
  }
  return (
    <View className="flex-1 bg-background">
      <WorkoutList
        workouts={workouts}
        onStartWorkout={startWorkout}
        isWorkoutRunning={running}
        runningWorkoutId={runningWorkoutId}
        onResume={resumeWorkout}
        onEditWorkout={handleEditWorkout}
        onCreateWorkout={navigateToNewWorkout}
        focusId={focusId}
        listHeader={
          <>
            {tabs}
            <View className="flex-row items-center justify-between gap-field">
              <UiText textRole="meta" accessibilityRole="header">
                {workouts.length} saved {workouts.length === 1 ? 'workout' : 'workouts'}
              </UiText>
              <Button
                variant="ghost"
                accessibilityLabel="Create workout"
                onPress={navigateToNewWorkout}
                className="flex-row gap-compact"
              >
                <Plus size={16} color={colors.accent} aria-hidden />
                <UiText textRole="captionEmphasis">Create</UiText>
              </Button>
            </View>
          </>
        }
        onDeleteWorkout={handleDeleteWorkout}
        refreshing={refreshing}
        onRefresh={() => void refresh()}
        onWorkoutPress={openWorkout}
      />
      <CadenceOverlay
        open={confirmOpen}
        onOpenChange={(open) => {
          if (!open) cancelDelete()
        }}
        title="Delete workout"
        dismissible={!deleting}
      >
        <UiText textRole="bodyMuted">
          Are you sure? This will permanently delete this workout.
        </UiText>
        {!!deleteError && <ErrorDisplay title="Cannot delete workout" message={deleteError} />}
        <Button
          variant="surface"
          disabled={deleting}
          loading={deleting}
          accessibilityLabel="Confirm delete workout"
          onPress={confirmDelete}
        >
          <UiText textRole="bodyDestructive">{deleting ? 'Deleting…' : 'Delete workout'}</UiText>
        </Button>
        <Button variant="secondary" disabled={deleting} onPress={cancelDelete}>
          Cancel
        </Button>
      </CadenceOverlay>
    </View>
  )
}
