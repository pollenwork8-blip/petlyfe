import type { Account, Pet } from '../types'
import { formatAddress } from './address'
import { age, fmt, today } from './format'
import { drawBrandMark } from './brandMark'
import { drawPetMark } from './petMark'
import { petTypeOf } from './petTypes'

// A real card's proportions (about 1.59:1), so it prints like a licence.
const W = 1000
const H = 632
const SCALE = 2

const INK = '#292D29'
const MUTE = '#5F665D'
const LINE = '#E3E9DC'
const PANEL = '#FBFBF6'
const ACCENT = '#145C42'
const LIME = '#C8F39A'
const CREAM = '#F7F7F2'
const SOFT = '#E5EDDF'

const FONT = 'Manrope, system-ui, -apple-system, "Segoe UI", sans-serif'
const FONT_HEAD = '"Bricolage Grotesque", Manrope, system-ui, sans-serif'

const HEAD_H = 84
const FOOT_Y = 524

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

/** A licence-style label: small caps with tracked-out letters. */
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
  align?: 'right',
): void {
  let cursor = align === 'right' ? x - trackedWidth(ctx, text, gap) : x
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

export function cardId(pet: Pet): string {
  return pet.cardNo ?? makeCardNo(pet)
}

/** Deterministic fallback for pets saved before card numbers existed. */
function makeCardNo(pet: Pet): string {
  const seed = pet.birthday || 'pet'
  let hash = 2166136261
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return 'PT-' + (hash >>> 0).toString(36).toUpperCase().padStart(6, '0').slice(-6)
}

export function idCardFileName(pet: Pet): string {
  const slug =
    pet.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'pet'
  return 'petlyfe-id-' + slug
}

export async function drawIdCard(
  canvas: HTMLCanvasElement,
  pet: Pet,
  acct: Account,
): Promise<void> {
  if (document.fonts) {
    try {
      await document.fonts.ready
    } catch {
      /* fall back to system fonts */
    }
  }

  canvas.width = W * SCALE
  canvas.height = H * SCALE
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0)
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'

  const cx = 22
  const cy = 22
  const cw = W - 44
  const ch = H - 44
  const bottom = cy + ch
  const right = cx + cw

  ctx.fillStyle = CREAM
  ctx.fillRect(0, 0, W, H)

  roundRect(ctx, cx, cy, cw, ch, 28)
  ctx.fillStyle = '#FFFFFF'
  ctx.fill()

  // the bands run to the card edge, so clip them to the rounded corners
  ctx.save()
  roundRect(ctx, cx, cy, cw, ch, 28)
  ctx.clip()

  ctx.fillStyle = ACCENT
  ctx.fillRect(cx, cy, cw, HEAD_H)
  // a faint diagonal pinstripe, the way a printed licence shimmers
  ctx.save()
  ctx.beginPath()
  ctx.rect(cx, cy, cw, HEAD_H)
  ctx.clip()
  ctx.strokeStyle = 'rgba(255,255,255,.06)'
  ctx.lineWidth = 8
  for (let x = -HEAD_H; x < cw + HEAD_H; x += 26) {
    ctx.beginPath()
    ctx.moveTo(cx + x, cy + HEAD_H)
    ctx.lineTo(cx + x + HEAD_H, cy)
    ctx.stroke()
  }
  ctx.restore()
  ctx.fillStyle = LIME
  ctx.fillRect(cx, cy + HEAD_H, cw, 4)

  ctx.fillStyle = SOFT
  ctx.fillRect(cx, FOOT_Y, cw, bottom - FOOT_Y)
  ctx.restore()

  // header: the official mark, then the plain-language licence line
  const marked = await drawBrandMark(ctx, 54, 36, 30)
  ctx.fillStyle = '#FFFFFF'
  if (!marked) {
    ctx.font = '800 26px ' + FONT
    ctx.fillText('PetLyfe', 54, 62)
  }

  ctx.globalAlpha = 0.8
  ctx.font = '800 9px ' + FONT
  tracked(ctx, 'COMPANION ANIMAL LICENCE', 54, 88, 1.3)
  ctx.globalAlpha = 1

  ctx.fillStyle = '#FFFFFF'
  ctx.globalAlpha = 0.72
  ctx.font = '800 9px ' + FONT
  tracked(ctx, 'LICENCE NO.', right - 54, 52, 1.2, 'right')
  ctx.globalAlpha = 1
  ctx.font = '800 21px ' + FONT
  ctx.textAlign = 'right'
  ctx.fillText(cardId(pet), right - 54, 80)
  ctx.textAlign = 'left'

  // portrait, cropped to a licence photo
  const px = 54
  const py = 132
  const pw = 176
  const ph = 220
  ctx.save()
  roundRect(ctx, px, py, pw, ph, 14)
  ctx.clip()
  ctx.fillStyle = SOFT
  ctx.fillRect(px, py, pw, ph)
  const photo = pet.photo ? await loadImage(pet.photo.data) : null
  if (photo) {
    const ratio = Math.max(pw / photo.width, ph / photo.height)
    const dw = photo.width * ratio
    const dh = photo.height * ratio
    ctx.drawImage(photo, px + (pw - dw) / 2, py + (ph - dh) / 2, dw, dh)
  } else {
    drawPetMark(ctx, px + pw / 2, py + ph / 2, 78, INK)
  }
  ctx.restore()
  roundRect(ctx, px, py, pw, ph, 14)
  ctx.strokeStyle = 'rgba(20,92,66,.16)'
  ctx.lineWidth = 1.5
  ctx.stroke()

  // species plate under the portrait
  const species = petTypeOf(pet.emoji)
  const speciesLabel = (species.charAt(0).toUpperCase() + species.slice(1)).toUpperCase()
  roundRect(ctx, px, 362, pw, 40, 10)
  ctx.fillStyle = SOFT
  ctx.fill()
  ctx.fillStyle = ACCENT
  ctx.font = '800 11.5px ' + FONT
  tracked(ctx, speciesLabel, px + (pw - trackedWidth(ctx, speciesLabel, 2.2)) / 2, 388, 2.2)

  ctx.fillStyle = INK
  ctx.font = '700 42px ' + FONT_HEAD
  ctx.fillText(fit(ctx, pet.name, right - 54 - 262), 262, 178)

  // the printed field block, ruled like a licence form
  const fx = 262
  const fy = 210
  const fw = right - 54 - fx
  const fh = 214
  roundRect(ctx, fx, fy, fw, fh, 12)
  ctx.fillStyle = PANEL
  ctx.fill()
  ctx.strokeStyle = LINE
  ctx.lineWidth = 1.5
  ctx.stroke()

  ctx.beginPath()
  ctx.moveTo(602, 228)
  ctx.lineTo(602, 406)
  ctx.stroke()

  const field = (label: string, value: string, x: number, y: number, maxWidth: number) => {
    ctx.fillStyle = MUTE
    ctx.font = '800 9.5px ' + FONT
    tracked(ctx, label, x, y, 1.1)
    ctx.fillStyle = INK
    ctx.font = '700 19px ' + FONT
    ctx.fillText(fit(ctx, value || '—', maxWidth), x, y + 25)
  }

  field('DATE OF BIRTH', fmt(pet.birthday), 286, 244, 290)
  field('BREED', pet.breed || '—', 626, 244, 296)
  field('SEX', pet.gender || '—', 286, 304, 290)
  field('MICROCHIP NO.', pet.microchip || 'Not set', 626, 304, 296)
  field('AGE', pet.birthday ? age(pet.birthday) : '—', 286, 364, 290)
  field('ISSUED', fmt(today()), 626, 364, 296)

  ctx.strokeStyle = LINE
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.moveTo(54, 442)
  ctx.lineTo(right - 54, 442)
  ctx.stroke()

  field('HOME ADDRESS', formatAddress(acct.address) || '—', 54, 470, right - 108)

  // footer: who to call, how to reach them, and what this card is
  field('OWNER', acct.owner || 'Not set', 54, 548, 262)
  field('CONTACT', acct.phone || acct.email || 'Not set', 356, 548, 330)

  ctx.globalAlpha = 0.66
  ctx.fillStyle = MUTE
  ctx.font = '800 8.5px ' + FONT
  tracked(ctx, 'LOCAL DOCUMENT', right - 54, 556, 0.9, 'right')
  tracked(ctx, 'NOT AN OFFICIAL REGISTRY ID', right - 54, 574, 0.9, 'right')
  ctx.globalAlpha = 1

  roundRect(ctx, cx, cy, cw, ch, 28)
  ctx.strokeStyle = 'rgba(20,92,66,.22)'
  ctx.lineWidth = 1.5
  ctx.stroke()
}

/** Minimal single-page PDF with the JPEG image as the only object. */
export function cardPdf(jpeg: Uint8Array, width: number, height: number): Blob {
  const pageW = 595
  const pageH = Math.round(((pageW * height) / width) * 100) / 100
  const encoder = new TextEncoder()
  const chunks: Uint8Array[] = []
  const offsets: number[] = []
  let length = 0

  const push = (data: Uint8Array | string) => {
    const bytes = typeof data === 'string' ? encoder.encode(data) : data
    chunks.push(bytes)
    length += bytes.length
  }

  const object = (id: number, dict: string, stream?: Uint8Array) => {
    offsets[id] = length
    push(id + ' 0 obj\n' + dict + '\n')
    if (stream) {
      push('stream\n')
      push(stream)
      push('\nendstream\n')
    }
    push('endobj\n')
  }

  push('%PDF-1.4\n')
  object(1, '<< /Type /Catalog /Pages 2 0 R >>')
  object(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>')
  object(
    3,
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' +
      pageW +
      ' ' +
      pageH +
      '] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>',
  )
  object(
    4,
    '<< /Type /XObject /Subtype /Image /Width ' +
      width +
      ' /Height ' +
      height +
      ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' +
      jpeg.length +
      ' >>',
    jpeg,
  )

  const content = encoder.encode('q ' + pageW + ' 0 0 ' + pageH + ' 0 0 cm /Im0 Do Q')
  object(5, '<< /Length ' + content.length + ' >>', content)

  const startXref = length
  push('xref\n0 6\n0000000000 65535 f \n')
  for (let id = 1; id <= 5; id++) push(String(offsets[id]).padStart(10, '0') + ' 00000 n \n')
  push('trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n' + startXref + '\n%%EOF\n')

  return new Blob(chunks, { type: 'application/pdf' })
}

export function saveBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 2000)
}
