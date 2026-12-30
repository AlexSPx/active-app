import { Platform } from 'react-native'
import { LibraryTabs } from '../../../navigation/LibraryTabs'
import { RoutineLibraryView } from '../../../features/routines/components/RoutineLibraryView'
import { useRoutineLibrary } from '../../../features/routines/hooks/useRoutineLibrary'

export default function RoutinesTab() {
  return (
    <RoutineLibraryView
      {...useRoutineLibrary()}
      tabs={Platform.OS === 'ios' ? <LibraryTabs current="Routines" /> : undefined}
    />
  )
}
