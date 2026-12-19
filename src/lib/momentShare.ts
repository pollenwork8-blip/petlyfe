import type { Pet } from '../types'
import { fmt, today } from './format'
import { drawBrandMark } from './brandMark'
import { drawPetMark } from './petMark'

// A 4:3 card: it shows whole in the Friends feed with no crop, and releases at
// 1200 × 900 as a sharp social graphic.
const W = 1200
const H = 900

const INK = '#292D29'
const GREEN = '#145C42'
const MUTE = '#4E554B'
const CREAM = '#FFFDF8'
const PAPER = '#FBF4E4'
const SUN = '#F2C84B'
const BROWN = '#8E4F12'
const LINE = '#E8DCC4'

const FONT_BODY = 'Manrope, system-ui, -apple-system, "Segoe UI", sans-serif'
const FONT_HEAD = '"Bricolage Grotesque", Manrope, system-ui, sans-serif'

export type PetMoment = {
  /** The sentence shown on the card and in the post. */
  text: string
  /** JPEG data URL of the finished card, ready to post. */
  dataUrl: string
  fileName: string
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

/** A photo frame: a round arch on top and soft square corners below. */
function arch(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const top = w / 2
  ctx.beginPath()
  ctx.moveTo(x, y + h - r)
  ctx.lineTo(x, y + top)
  ctx.arc(x + top, y + top, top, Math.PI, 0)
  ctx.lineTo(x + w, y + h - r)
  ctx.arcTo(x + w, y + h, x + w - r, y + h, r)
  ctx.arcTo(x, y + h, x, y + h - r, r)
  ctx.closePath()
}

/** A soft colour pool with no hard edge, so the paper stays warm. */
function glow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  rgb: string,
  strength = 0.9,
) {
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r)
  g.addColorStop(0, 'rgba(' + rgb + ',' + strength + ')')
  g.addColorStop(1, 'rgba(' + rgb + ',0)')
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.arc(cx, cy, r, 0, Math.PI * 2)
  ctx.fill()
}

function sparkle(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  color: string,
) {
  const k = r * 0.18
  ctx.save()
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.moveTo(cx, cy - r)
  ctx.quadraticCurveTo(cx + k, cy - k, cx + r, cy)
  ctx.quadraticCurveTo(cx + k, cy + k, cx, cy + r)
  ctx.quadraticCurveTo(cx - k, cy + k, cx - r, cy)
  ctx.quadraticCurveTo(cx - k, cy - k, cx, cy - r)
  ctx.closePath()
  ctx.fill()
  ctx.restore()
}

function trackedWidth(ctx: CanvasRenderingContext2D, text: string, gap: number): number {
  let width = 0
  for (const char of text) width += ctx.measureText(char).width + gap
  return width - gap
}

function tracked(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  gap: number,
): void {
  let cursor = x
  for (const char of text) {
    ctx.fillText(char, cursor, y)
    cursor += ctx.measureText(char).width + gap
  }
}

function fit(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text
  let out = text
  while (out.length > 1 && ctx.measureText(out + '…').width > maxWidth) out = out.slice(0, -1)
  return out.trimEnd() + '…'
}

/** Greedy word wrap that drops whatever does not fit in `maxLines`. */
function wrap(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const words = text.split(/\s+/).filter(Boolean)
  const lines: string[] = []
  let line = ''
  for (const word of words) {
    const next = line ? line + ' ' + word : word
    if (ctx.measureText(next).width <= maxWidth || !line) {
      line = next
      continue
    }
    lines.push(line)
    line = word
    if (lines.length === maxLines) break
  }
  if (lines.length < maxLines && line) lines.push(line)
  if (lines.length > maxLines) lines.length = maxLines
  const last = lines.length - 1
  if (last >= 0) lines[last] = fit(ctx, lines[last], maxWidth)
  return lines
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const image = new Image()
    // A stored photo comes from another host; CORS lets the canvas keep it.
    image.crossOrigin = 'anonymous'
    image.onload = () => resolve(image)
    image.onerror = () => resolve(null)
    image.src = src
  })
}

const slug = (name: string): string =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'pet'

export async function drawPetMoment(
  canvas: HTMLCanvasElement,
  pet: Pet,
  name: string,
  ageText: string,
): Promise<void> {
  if (document.fonts) {
    try {
      await document.fonts.ready
      await Promise.all([
        document.fonts.load('800 96px "Bricolage Grotesque"'),
        document.fonts.load('800 24px Manrope'),
        document.fonts.load('700 24px Manrope'),
      ])
    } catch {
      /* fall back to system fonts */
    }
  }

  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'

  // Warm paper with soft pools of the brand's mint, butter and blush.
  ctx.fillStyle = PAPER
  ctx.fillRect(0, 0, W, H)
  glow(ctx, 1150, 40, 380, '229,237,223', 0.95)
  glow(ctx, 40, 900, 400, '251,239,201', 0.95)
  glow(ctx, 1190, 860, 290, '249,226,211', 0.85)

  // Faint paw prints sit on the paper, away from the words.
  drawPetMark(ctx, 596, 118, 104, 'rgba(20,92,66,.07)')
  drawPetMark(ctx, 1116, 806, 116, 'rgba(142,79,18,.06)')

  const marked = await drawBrandMark(ctx, 64, 52, 32, true)
  if (!marked) {
    ctx.fillStyle = GREEN
    ctx.font = '800 30px ' + FONT_HEAD
    ctx.fillText('PetLyfe', 64, 82)
  }

  // The photo: a sun-backed print with an arch frame, like a card on a desk.
  ctx.save()
  ctx.translate(322, 456)
  ctx.rotate((-3.5 * Math.PI) / 180)
  ctx.shadowColor = 'rgba(20,40,25,.16)'
  ctx.shadowBlur = 28
  ctx.shadowOffsetY = 12
  roundRect(ctx, -222, -292, 444, 584, 62)
  ctx.fillStyle = SUN
  ctx.fill()
  ctx.restore()

  const fx = 112
  const fy = 170
  const fw = 420
  const fh = 560
  ctx.save()
  ctx.shadowColor = 'rgba(20,40,25,.24)'
  ctx.shadowBlur = 36
  ctx.shadowOffsetY = 16
  arch(ctx, fx, fy, fw, fh, 46)
  ctx.fillStyle = CREAM
  ctx.fill()
  ctx.restore()

  const pad = 14
  const ix = fx + pad
  const iy = fy + pad
  const iw = fw - pad * 2
  const ih = fh - pad * 2
  ctx.save()
  arch(ctx, ix, iy, iw, ih, 34)
  ctx.clip()
  ctx.fillStyle = '#E5EDDF'
  ctx.fillRect(ix, iy, iw, ih)
  const photo = pet.photo ? await loadImage(pet.photo.data) : null
  if (photo) {
    const scale = Math.max(iw / photo.width, ih / photo.height)
    const dw = photo.width * scale
    const dh = photo.height * scale
    ctx.drawImage(photo, ix + (iw - dw) / 2, iy + (ih - dh) / 2, dw, dh)
    const shade = ctx.createLinearGradient(0, iy, 0, iy + ih)
    shade.addColorStop(0, 'rgba(0,0,0,0)')
    shade.addColorStop(1, 'rgba(8,28,20,.18)')
    ctx.fillStyle = shade
    ctx.fillRect(ix, iy, iw, ih)
  } else {
    drawPetMark(ctx, fx + fw / 2, fy + fh / 2, 150, GREEN)
  }
  ctx.restore()

  // A paw seal sits over the corner of the frame.
  const bx = fx + fw - 42
  const by = fy + fh - 46
  ctx.beginPath()
  ctx.arc(bx, by, 46, 0, Math.PI * 2)
  ctx.fillStyle = CREAM
  ctx.fill()
  ctx.beginPath()
  ctx.arc(bx, by, 38, 0, Math.PI * 2)
  ctx.fillStyle = GREEN
  ctx.fill()
  drawPetMark(ctx, bx, by, 42, CREAM)

  sparkle(ctx, 568, 230, 20, SUN)
  sparkle(ctx, 86, 674, 14, SUN)
  sparkle(ctx, 1122, 268, 13, SUN)
  ctx.beginPath()
  ctx.arc(556, 646, 5, 0, Math.PI * 2)
  ctx.fillStyle = 'rgba(20,92,66,.28)'
  ctx.fill()

  // Right column: the date, the pet's name, and the age sentence.
  const colX = 628
  const maxW = W - colX - 64

  const sentenceSize = (size: number) => {
    ctx.font = '800 ' + size + 'px ' + FONT_HEAD
    const wIs = ctx.measureText('is').width
    const wAge = ctx.measureText(ageText).width
    const wToday = ctx.measureText('today.').width
    const pillPad = Math.round(size * 0.36)
    const gap = Math.round(size * 0.28)
    const pillW = wAge + pillPad * 2
    return { wIs, pillW, wToday, pillPad, gap, total: wIs + gap + pillW + gap + wToday }
  }

  let size = 58
  let metrics = sentenceSize(size)
  while (metrics.total > maxW && size > 38) {
    size -= 2
    metrics = sentenceSize(size)
  }
  const pillH = Math.round(size * 1.24)
  const pillR = pillH / 2

  let nameSize = 96
  ctx.font = '800 ' + nameSize + 'px ' + FONT_HEAD
  while (nameSize > 62 && ctx.measureText(name).width > maxW) {
    nameSize -= 2
    ctx.font = '800 ' + nameSize + 'px ' + FONT_HEAD
  }
  let nameLines = [name]
  if (ctx.measureText(name).width > maxW) {
    nameSize = 58
    ctx.font = '800 ' + nameSize + 'px ' + FONT_HEAD
    nameLines = wrap(ctx, name, maxW, 2)
  }
  const nameLineH = Math.round(nameSize * 1.14)
  const nameH = nameLines.length * nameLineH
  const kickerH = 42
  const gapKicker = 28
  const gapName = 24
  const totalH = kickerH + gapKicker + nameH + gapName + pillH
  const startY = Math.round(450 - totalH / 2)

  // Date pill.
  const dateText = ('Today · ' + fmt(today())).toUpperCase()
  ctx.font = '800 16px ' + FONT_BODY
  const dateW = trackedWidth(ctx, dateText, 1.7)
  const datePillW = Math.ceil(dateW) + 56
  roundRect(ctx, colX, startY, datePillW, kickerH, kickerH / 2)
  ctx.fillStyle = CREAM
  ctx.fill()
  ctx.strokeStyle = LINE
  ctx.lineWidth = 1.5
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(colX + 22, startY + kickerH / 2, 5, 0, Math.PI * 2)
  ctx.fillStyle = GREEN
  ctx.fill()
  ctx.fillStyle = BROWN
  ctx.textBaseline = 'middle'
  tracked(ctx, dateText, colX + 36, startY + kickerH / 2 + 1, 1.7)

  // Name.
  ctx.fillStyle = GREEN
  ctx.font = '800 ' + nameSize + 'px ' + FONT_HEAD
  let nameTop = startY + kickerH + gapKicker
  for (const line of nameLines) {
    ctx.fillText(line, colX, nameTop + nameLineH / 2 + 2)
    nameTop += nameLineH
  }

  // "is [10 mo] today."
  const sentTop = startY + kickerH + gapKicker + nameH + gapName
  const mid = sentTop + pillH / 2 + 1
  ctx.font = '800 ' + size + 'px ' + FONT_HEAD
  ctx.fillStyle = INK
  let sx = colX
  ctx.fillText('is', sx, mid)
  sx += metrics.wIs + metrics.gap
  roundRect(ctx, sx, sentTop, metrics.pillW, pillH, pillR)
  ctx.fillStyle = GREEN
  ctx.fill()
  ctx.fillStyle = CREAM
  ctx.fillText(ageText, sx + metrics.pillPad, mid)
  sx += metrics.pillW + metrics.gap
  ctx.fillStyle = INK
  ctx.fillText('today.', sx, mid)

  ctx.textBaseline = 'alphabetic'

  // Footer line under the words.
  ctx.strokeStyle = 'rgba(41,45,41,.12)'
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.moveTo(colX, 772)
  ctx.lineTo(W - 64, 772)
  ctx.stroke()
  ctx.fillStyle = MUTE
  ctx.font = '700 24px ' + FONT_BODY
  ctx.fillText('petlyfe.co.za', colX, 816)
}

/** Renders the milestone card and returns the caption and JPEG to post. */
export async function petMoment(
  pet: Pet,
  name: string,
  ageText: string,
): Promise<PetMoment | null> {
  try {
    const canvas = document.createElement('canvas')
    await drawPetMoment(canvas, pet, name, ageText)
    return {
      text: name + ' is ' + ageText + ' today.',
      dataUrl: canvas.toDataURL('image/jpeg', 0.88),
      fileName: 'petlyfe-moment-' + slug(name) + '.jpg',
    }
  } catch {
    return null
  }
}
