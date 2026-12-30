import { Platform } from 'react-native'
import { LibraryTabs } from '../../../navigation/LibraryTabs'
import { WorkoutLibraryView } from '../../../features/workouts/components/WorkoutLibraryView'
import { useWorkoutLibrary } from '../../../features/workouts/hooks/useWorkoutLibrary'

export default function WorkoutsInnerTab() {
  return (
    <WorkoutLibraryView
      {...useWorkoutLibrary()}
      tabs={Platform.OS === 'ios' ? <LibraryTabs current="Workouts" /> : undefined}
    />
  )
}
