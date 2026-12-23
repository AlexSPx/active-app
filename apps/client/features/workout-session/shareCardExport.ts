import type { RefObject } from 'react'
import { Platform, type ViewInstance } from 'react-native'
import * as MediaLibrary from 'expo-media-library'
import * as Sharing from 'expo-sharing'
import { captureRef } from 'react-native-view-shot'
import {
  CARD_PALETTES,
  CARD_SCENES,
  type CardScene,
  type SessionFinishCardModel,
  type ShareCardStyle,
} from './sessionFinishCard'

import { discCenterY, rings, plates, brandPath, posterText } from './shareCardLayout'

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
    scrim.addColorStop(0.45, 'rgba(10, 9, 14, 0.48)')
    scrim.addColorStop(1, 'rgba(10, 9, 14, 0.62)')
    ctx.fillStyle = scrim
    ctx.fillRect(0, 0, width, height)
  }
  // style === 'transparent' leaves canvas pixels untouched for a true alpha PNG.

  ctx.scale(width / 320, height / 400)
  if (palette.disc) {
    ctx.save()
    ctx.translate(239, discCenterY)
    ctx.rotate(-Math.PI / 6)
    ctx.fillStyle = palette.disc
    ctx.beginPath()
    ctx.arc(0, 0, 114, 0, 2 * Math.PI)
    ctx.fill()
    ctx.strokeStyle = palette.accent
    ctx.globalAlpha = 0.22
    for (const radius of rings) {
      ctx.beginPath()
      ctx.arc(0, 0, radius, 0, 2 * Math.PI)
      ctx.stroke()
    }
    ctx.globalAlpha = 1
    ctx.fillStyle = palette.accent
    for (const [x, y, w, h, r] of plates) {
      ctx.beginPath()
      ctx.roundRect(x, y, w, h, r)
      ctx.fill()
    }
    ctx.restore()
  }
  for (const { text, x, y, fontSize, fill } of posterText(model, style)) {
    ctx.fillStyle = fill
    ctx.font = `600 ${fontSize}px "DM Sans Semibold", "DM Sans", sans-serif`
    ctx.fillText(text, x, y)
  }
  ctx.strokeStyle = palette.ink
  ctx.globalAlpha = 0.28
  ctx.stroke(new Path2D('M22 278H298'))
  ctx.globalAlpha = 1
  ctx.strokeStyle = palette.accent
  ctx.lineWidth = 2.5
  ctx.lineCap = 'round'
  ctx.stroke(new Path2D(brandPath))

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
