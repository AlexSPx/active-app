// A one-use in-memory handoff to the mounted routine draft. No URL carries workout data.
let nextTicket = 0
const tickets = new Map<string, string | null>()

export function startWorkoutPickerReturn(): string {
  const ticket = String(++nextTicket)
  tickets.set(ticket, null)
  return ticket
}

export function recordWorkoutPickerReturn(ticket: string | undefined, workoutId: string): void {
  if (ticket && tickets.has(ticket)) tickets.set(ticket, workoutId)
}

export function takeWorkoutPickerReturn(ticket: string): string | null {
  const id = tickets.get(ticket) ?? null
  tickets.delete(ticket)
  return id
}
