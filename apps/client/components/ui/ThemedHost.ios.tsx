import { Host, type HostProps } from '@expo/ui/swift-ui'
import { useUniwind } from 'uniwind'

export function ThemedHost(props: Omit<HostProps, 'colorScheme'>) {
  const { theme } = useUniwind()
  return <Host {...props} colorScheme={theme.endsWith('dark') ? 'dark' : 'light'} />
}
