import type { MenuAction } from './ActionMenu'

export type CardActionsProps = {
  id: string
  title: string
  subtitle: string
  detail?: string
  actions: MenuAction[]
  swipeActions: MenuAction[]
  children: React.ReactElement
}

export function CardActions({ children }: CardActionsProps) {
  return children
}
