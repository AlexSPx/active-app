import { View } from 'react-native'
import { UiText } from '../../../components/ui/Controls'

export function RecordBadge({ count }: { count?: number }) {
  return (
    <View className="min-h-6 justify-center rounded-[9px] bg-peach px-2">
      <UiText
        textRole="captionEmphasis"
        className="text-on-peach"
        accessibilityLabel={
          count ? `${count} personal ${count === 1 ? 'record' : 'records'}` : 'Personal record'
        }
      >
        {count ? `${count} PR${count === 1 ? '' : 's'}` : 'PR'}
      </UiText>
    </View>
  )
}
