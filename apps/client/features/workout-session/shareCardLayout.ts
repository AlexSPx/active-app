import {
  CARD_PALETTES,
  type SessionFinishCardModel,
  type ShareCardStyle,
} from './sessionFinishCard'

// Native SVG and web canvas use the same 320 × 400 artwork coordinates.
export const discCenterY = 76
export const rings = [96, 83, 70]
export const plates = [
  [-89, -6, 178, 12, 6],
  [-76, -32, 19, 64, 8],
  [-54, -50, 19, 100, 8],
  [34, -50, 19, 100, 8],
  [56, -32, 19, 64, 8],
] as const
export const brandPath = 'M23 372v8m5-12v16m14-16v16m5-12v8m-19-4h14'

export function posterText(model: SessionFinishCardModel, style: ShareCardStyle) {
  const { ink, accent } = CARD_PALETTES[style]
  const { duration, totalSets, exerciseCount, volume, unit } = model
  const main = volume ?? duration
  const stats = [
    [String(totalSets), 'Sets'],
    [String(exerciseCount), 'Exercises'],
  ]
  if (volume) stats.unshift([duration, 'Duration'])
  const title = Array.from(model.workoutTitle.trim())
  const name = title.length > 23 ? title.slice(0, 22).join('') + '…' : title.join('')
  const size = Math.min(64, 365 / Math.max(main.length, 1))
  const line = (text: string, x: number, y: number, fontSize: number, fill: string = ink) => ({
    text,
    x,
    y,
    fontSize,
    fill,
  })
  return [
    line(model.dateLabel, 21, 34, 14),
    line(name, 20, 164, Math.min(24, 325 / Math.max(name.length, 1))),
    line(main, 18, 228, size),
    ...(volume
      ? [
          line(
            unit,
            22 + size * Array.from(main).reduce((w, c) => w + (c === ',' ? 0.31 : 0.63), 0),
            228,
            25
          ),
        ]
      : []),
    line(volume ? 'Total volume' : 'Duration', 22, 253, 15, accent),
    ...stats.flatMap(([value, label], i) => {
      const x = 22 + (i * 296) / stats.length
      return [line(value, x, 311, Math.min(20, 130 / value.length)), line(label, x, 331, 13)]
    }),
    line('active next', 56, 381, 14),
  ]
}
