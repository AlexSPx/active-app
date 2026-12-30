import { Image } from 'expo-image'

function symbol(source: `sf:${string}`) {
  return function DockIcon({
    color,
    size,
    opacity = 1,
  }: {
    color: string
    size: number
    opacity?: number
  }) {
    return (
      <Image
        source={source}
        accessible={false}
        contentFit="contain"
        tintColor={color}
        style={{ width: size, height: size, opacity }}
      />
    )
  }
}

export const Home = symbol('sf:house.fill')
export const Clock = symbol('sf:clock.arrow.circlepath')
export const Dumbbell = symbol('sf:dumbbell.fill')
export const Library = symbol('sf:books.vertical.fill')
export const MessageCircle = symbol('sf:message')
