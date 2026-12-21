import type { RefObject } from 'react'
import { Platform, type ViewInstance } from 'react-native'
import * as MediaLibrary from 'expo-media-library'
import * as Sharing from 'expo-sharing'
import { captureRef } from 'react-native-view-shot'
import {
  buildSmoothTraceGeometry,
  CARD_PALETTES,
  CARD_SCENES,
  type CardScene,
  type SessionFinishCardModel,
  type ShareCardStyle,
} from './sessionFinishCard'

export const SHARE_CARD_EXPORT_WIDTH = 1080
export const SHARE_CARD_EXPORT_HEIGHT = 1350

export function shareCardFilename(workoutTitle: string, style: ShareCardStyle): string {
  const slug =
    workoutTitle
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'workout'
  return `active-next-${slug}-${style}.png`
}

function drawSceneOnCanvas(
  ctx: CanvasRenderingContext2D,
  scene: CardScene,
  width: number,
  height: number
) {
  const gx = (parseFloat(scene.cx) / 100) * width
  const gy = (parseFloat(scene.cy) / 100) * height
  const key = ctx.createRadialGradient(gx, gy, 24, gx, gy, Math.max(width, height) * 0.72)
  key.addColorStop(0, scene.a)
  key.addColorStop(0.5, scene.b)
  key.addColorStop(1, scene.c)
  ctx.fillStyle = key
  ctx.fillRect(0, 0, width, height)

  const rim = ctx.createRadialGradient(
    width * 0.18,
    height * 0.88,
    24,
    width * 0.18,
    height * 0.88,
    width * 0.58
  )
  rim.addColorStop(0, `${scene.accent}88`)
  rim.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = rim
  ctx.fillRect(0, 0, width, height)
}

function loadWebImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new window.Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Could not load background photo'))
    img.src = src
  })
}

async function renderWebCardPngDataUrl(input: {
  model: SessionFinishCardModel
  style: ShareCardStyle
  photoUri: string | null
  sceneIndex: number
}): Promise<string> {
  if (typeof document === 'undefined') {
    throw new Error('Canvas export is unavailable in this environment')
  }

  const { model, style, photoUri, sceneIndex } = input
  const width = SHARE_CARD_EXPORT_WIDTH
  const height = SHARE_CARD_EXPORT_HEIGHT
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Could not initialize export canvas')

  const palette = CARD_PALETTES[style]

  if (style === 'plum' || style === 'mint') {
    ctx.fillStyle = palette.background
    ctx.fillRect(0, 0, width, height)
  } else if (style === 'photo') {
    const scene = CARD_SCENES[sceneIndex % CARD_SCENES.length]
    if (photoUri) {
      try {
        const img = await loadWebImage(photoUri)
        const scale = Math.max(width / img.width, height / img.height)
        const dw = img.width * scale
        const dh = img.height * scale
        ctx.drawImage(img, (width - dw) / 2, (height - dh) / 2, dw, dh)
      } catch {
        drawSceneOnCanvas(ctx, scene, width, height)
      }
    } else {
      drawSceneOnCanvas(ctx, scene, width, height)
    }

    const scrim = ctx.createLinearGradient(0, 0, 0, height)
    scrim.addColorStop(0, 'rgba(10, 9, 14, 0.40)')
    scrim.addColorStop(0.45, 'rgba(10, 9, 14, 0.16)')
    scrim.addColorStop(1, 'rgba(10, 9, 14, 0.62)')
    ctx.fillStyle = scrim
    ctx.fillRect(0, 0, width, height)
  }
  // style === 'transparent' leaves canvas pixels untouched for a true alpha PNG.

  if (palette.shadow) {
    ctx.shadowColor = 'rgba(0, 0, 0, 0.45)'
    ctx.shadowBlur = 24
    ctx.shadowOffsetY = 6
  }

  const pad = 78
  const fontFamily = '"DM Sans", -apple-system, BlinkMacSystemFont, sans-serif'

  ctx.fillStyle = palette.ink
  ctx.font = `600 44px ${fontFamily}`
  ctx.fillText(model.workoutTitle, pad, 118)

  if (model.dateLabel) {
    ctx.fillStyle = palette.sub
    ctx.font = `500 32px ${fontFamily}`
    const dateText = model.dateLabel.toUpperCase()
    ctx.fillText(dateText, width - pad - ctx.measureText(dateText).width, 116)
  }

  ctx.fillStyle = palette.sub
  ctx.font = `500 36px ${fontFamily}`
  ctx.fillText(model.heroLabel, pad, 440)

  ctx.fillStyle = palette.ink
  ctx.font = `700 156px ${fontFamily}`
  ctx.fillText(model.heroValue, pad, 590)
  if (model.heroUnit) {
    const numW = ctx.measureText(model.heroValue).width
    ctx.fillStyle = palette.sub
    ctx.font = `500 64px ${fontFamily}`
    ctx.fillText(model.heroUnit, pad + numW + 18, 590)
  }

  if (model.heroDelta) {
    ctx.fillStyle = palette.accent
    ctx.font = `600 40px ${fontFamily}`
    ctx.fillText(model.heroDelta, pad, 656)
  }

  const trace = buildSmoothTraceGeometry(model.tracePoints, width - pad * 2, 168, 12, 18)
  if (trace.coords.length >= 2) {
    ctx.save()
    ctx.translate(pad, 725)
    ctx.beginPath()
    ctx.moveTo(trace.coords[0][0], trace.coords[0][1])
    for (let i = 0; i < trace.coords.length - 1; i++) {
      const p0 = trace.coords[Math.max(0, i - 1)]
      const p1 = trace.coords[i]
      const p2 = trace.coords[i + 1]
      const p3 = trace.coords[Math.min(trace.coords.length - 1, i + 2)]
      ctx.bezierCurveTo(
        p1[0] + (p2[0] - p0[0]) / 6,
        p1[1] + (p2[1] - p0[1]) / 6,
        p2[0] - (p3[0] - p1[0]) / 6,
        p2[1] - (p3[1] - p1[1]) / 6,
        p2[0],
        p2[1]
      )
    }
    ctx.strokeStyle = palette.trace
    ctx.lineWidth = 9
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.stroke()

    if (trace.startPoint) {
      ctx.save()
      ctx.globalAlpha = 0.48
      ctx.beginPath()
      ctx.arc(trace.startPoint[0], trace.startPoint[1], 8.5, 0, Math.PI * 2)
      ctx.fillStyle = palette.trace
      ctx.fill()
      ctx.restore()
    }
    if (trace.endPoint) {
      ctx.beginPath()
      ctx.arc(trace.endPoint[0], trace.endPoint[1], 15, 0, Math.PI * 2)
      ctx.fillStyle = palette.accent
      ctx.fill()
    }
    ctx.restore()
  }

  const colW = (width - pad * 2) / 3
  model.stats.forEach((stat, index) => {
    const x = pad + index * colW
    ctx.fillStyle = palette.sub
    ctx.font = `500 31px ${fontFamily}`
    ctx.fillText(stat.label, x, 1110)
    ctx.fillStyle = palette.ink
    ctx.font = `600 52px ${fontFamily}`
    ctx.fillText(stat.value, x, 1172)
  })

  // Minimalist barbell brand mark + wordmark
  ctx.save()
  ctx.translate(pad, 1236)
  ctx.strokeStyle = palette.ink
  ctx.globalAlpha = 0.85
  ctx.lineWidth = 3.2
  ctx.lineCap = 'round'
  const barPath = new Path2D('M5 14v10M11 8v22M29 8v22M35 14v10M11 19h18')
  ctx.stroke(barPath)
  ctx.restore()

  ctx.fillStyle = palette.sub
  ctx.font = `600 34px ${fontFamily}`
  ctx.fillText('active next', pad + 54, 1266)

  return canvas.toDataURL('image/png')
}

export async function captureShareCardPng(input: {
  viewRef: RefObject<ViewInstance | null>
  model: SessionFinishCardModel
  style: ShareCardStyle
  photoUri: string | null
  sceneIndex: number
}): Promise<string> {
  if (Platform.OS === 'web') {
    return renderWebCardPngDataUrl(input)
  }

  const target = input.viewRef.current
  if (!target) throw new Error('Share card is not ready yet')

  return captureRef(target as unknown as Parameters<typeof captureRef>[0], {
    format: 'png',
    result: 'tmpfile',
    width: SHARE_CARD_EXPORT_WIDTH,
    height: SHARE_CARD_EXPORT_HEIGHT,
  })
}

function triggerWebDownload(dataUrl: string, filename: string) {
  if (typeof document === 'undefined') return
  const link = document.createElement('a')
  link.download = filename
  link.href = dataUrl
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
}

export async function shareWorkoutCardImage(input: {
  uri: string
  workoutTitle: string
  style: ShareCardStyle
}): Promise<{ shared: boolean; message: string }> {
  const filename = shareCardFilename(input.workoutTitle, input.style)

  if (Platform.OS === 'web') {
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        const blob = await (await fetch(input.uri)).blob()
        const file = new File([blob], filename, { type: 'image/png' })
        if (!navigator.canShare || navigator.canShare({ files: [file] })) {
          await navigator.share({ title: input.workoutTitle, files: [file] })
          return { shared: true, message: 'Shared workout card.' }
        }
      }
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        return { shared: false, message: '' }
      }
    }
    triggerWebDownload(input.uri, filename)
    return {
      shared: true,
      message:
        input.style === 'transparent'
          ? 'Downloaded transparent PNG sticker.'
          : 'Downloaded workout card PNG.',
    }
  }

  const available = await Sharing.isAvailableAsync()
  if (!available) {
    return { shared: false, message: 'Sharing is unavailable on this device.' }
  }

  await Sharing.shareAsync(input.uri, {
    mimeType: 'image/png',
    UTI: 'public.png',
    dialogTitle: `Share ${input.workoutTitle}`,
  })
  return { shared: true, message: '' }
}

export async function saveWorkoutCardImage(input: {
  uri: string
  workoutTitle: string
  style: ShareCardStyle
}): Promise<{ saved: boolean; message: string }> {
  const filename = shareCardFilename(input.workoutTitle, input.style)

  if (Platform.OS === 'web') {
    triggerWebDownload(input.uri, filename)
    return {
      saved: true,
      message:
        input.style === 'transparent'
          ? 'Downloaded transparent PNG sticker.'
          : 'Downloaded workout card PNG.',
    }
  }

  const permission = await MediaLibrary.requestPermissionsAsync(true, ['photo'])
  if (!permission.granted) {
    return {
      saved: false,
      message: 'Allow photo library access to save your workout card.',
    }
  }

  await MediaLibrary.Asset.create(input.uri)
  return {
    saved: true,
    message:
      input.style === 'transparent'
        ? 'Saved transparent PNG sticker to Photos.'
        : 'Saved workout card to Photos.',
  }
}
