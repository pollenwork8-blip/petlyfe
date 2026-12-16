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

const INK = '#F7F7F2'
const MUTE = '#B4CEC0'
const LINE = 'rgba(255,255,255,.13)'
const LIME = '#C8F39A'
const CREAM = '#F7F7F2'

const FONT = 'Manrope, system-ui, -apple-system, "Segoe UI", sans-serif'
const FONT_HEAD = '"Bricolage Grotesque", Manrope, system-ui, sans-serif'

/** A soft foil sweep: warm cream into brand lime and back. */
function foil(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1)
  g.addColorStop(0, '#FAF8E8')
  g.addColorStop(0.24, '#D3F6AC')
  g.addColorStop(0.5, '#C8F39A')
  g.addColorStop(0.72, '#EFE8C0')
  g.addColorStop(1, '#9FD77E')
  return g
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

  const cx = 20
  const cy = 18
  const cw = W - 40
  const ch = H - 36
  const left = 70
  const innerRight = 930
  const radius = 30

  // cream paper with a soft shadow under the card
  ctx.fillStyle = '#F5F0E4'
  ctx.fillRect(0, 0, W, H)

  ctx.save()
  ctx.shadowColor = 'rgba(8,28,20,.26)'
  ctx.shadowBlur = 22
  ctx.shadowOffsetY = 9
  roundRect(ctx, cx, cy, cw, ch, radius)
  ctx.fillStyle = '#0C3B2C'
  ctx.fill()
  ctx.restore()

  // everything on the card is clipped to its rounded corners
  ctx.save()
  roundRect(ctx, cx, cy, cw, ch, radius)
  ctx.clip()

  const bg = ctx.createLinearGradient(cx, cy, cx + cw, cy + ch)
  bg.addColorStop(0, '#0B3B2C')
  bg.addColorStop(0.46, '#145C42')
  bg.addColorStop(1, '#082B21')
  ctx.fillStyle = bg
  ctx.fillRect(cx, cy, cw, ch)

  // soft light pools keep the green from looking flat
  const glowTop = ctx.createRadialGradient(860, 10, 0, 860, 10, 470)
  glowTop.addColorStop(0, 'rgba(200,243,154,.19)')
  glowTop.addColorStop(0.55, 'rgba(200,243,154,.05)')
  glowTop.addColorStop(1, 'rgba(200,243,154,0)')
  ctx.fillStyle = glowTop
  ctx.fillRect(cx, cy, cw, ch)

  const glowBottom = ctx.createRadialGradient(90, 610, 0, 90, 610, 420)
  glowBottom.addColorStop(0, 'rgba(64,157,119,.24)')
  glowBottom.addColorStop(1, 'rgba(64,157,119,0)')
  ctx.fillStyle = glowBottom
  ctx.fillRect(cx, cy, cw, ch)

  // fine interlaced security lines, like a printed banknote
  ctx.save()
  ctx.strokeStyle = 'rgba(222,246,205,.055)'
  ctx.lineWidth = 1.1
  for (let i = 0; i < 18; i++) {
    const base = -18 + i * 39
    ctx.beginPath()
    for (let x = cx; x <= cx + cw; x += 12) {
      const y =
        base + Math.sin(x / 106 + i * 0.42) * 13 + Math.sin(x / 248 + i * 0.71) * 15
      if (x === cx) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
    ctx.stroke()
  }
  ctx.restore()

  // a faint paw watermark in the top corner
  drawPetMark(ctx, 886, 152, 236, 'rgba(200,243,154,.05)')

  // diagonal sheen across the surface
  const sheen = ctx.createLinearGradient(cx, cy, cx + cw, cy + ch)
  sheen.addColorStop(0, 'rgba(255,255,255,.07)')
  sheen.addColorStop(0.32, 'rgba(255,255,255,.015)')
  sheen.addColorStop(0.6, 'rgba(255,255,255,0)')
  sheen.addColorStop(1, 'rgba(255,255,255,.035)')
  ctx.fillStyle = sheen
  ctx.fillRect(cx, cy, cw, ch)
  ctx.restore()

  // header: the official mark, the document line, and the card number in foil
  const marked = await drawBrandMark(ctx, left, 46, 28)
  if (!marked) {
    ctx.fillStyle = CREAM
    ctx.font = '800 25px ' + FONT
    ctx.fillText('PetLyfe', left, 70)
  }

  ctx.strokeStyle = 'rgba(247,247,242,.22)'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(242, 49)
  ctx.lineTo(242, 75)
  ctx.stroke()

  ctx.fillStyle = 'rgba(247,247,242,.78)'
  ctx.font = '800 9.5px ' + FONT
  tracked(ctx, 'COMPANION ANIMAL LICENCE', 258, 68, 1.5)

  ctx.fillStyle = 'rgba(247,247,242,.64)'
  ctx.font = '800 8.5px ' + FONT
  tracked(ctx, 'LICENCE NO.', innerRight, 50, 1.2, 'right')
  ctx.fillStyle = foil(ctx, innerRight - 172, 58, innerRight, 82)
  ctx.font = '800 22px ' + FONT
  ctx.textAlign = 'right'
  ctx.fillText(cardId(pet), innerRight, 78)
  ctx.textAlign = 'left'

  const rule = ctx.createLinearGradient(left, 0, innerRight, 0)
  rule.addColorStop(0, 'rgba(200,243,154,.42)')
  rule.addColorStop(0.5, 'rgba(247,247,242,.15)')
  rule.addColorStop(1, 'rgba(200,243,154,.08)')
  ctx.fillStyle = rule
  ctx.fillRect(left, 98, innerRight - left, 1)

  // portrait, cropped to a tall licence photo
  const px = left
  const py = 124
  const pw = 204
  const ph = 264
  ctx.save()
  roundRect(ctx, px, py, pw, ph, 18)
  ctx.clip()
  ctx.fillStyle = '#0F4937'
  ctx.fillRect(px, py, pw, ph)
  const photo = pet.photo ? await loadImage(pet.photo.data) : null
  if (photo) {
    const ratio = Math.max(pw / photo.width, ph / photo.height)
    const dw = photo.width * ratio
    const dh = photo.height * ratio
    ctx.drawImage(photo, px + (pw - dw) / 2, py + (ph - dh) / 2, dw, dh)
    const shade = ctx.createLinearGradient(0, py, 0, py + ph)
    shade.addColorStop(0, 'rgba(0,0,0,.08)')
    shade.addColorStop(0.5, 'rgba(0,0,0,0)')
    shade.addColorStop(1, 'rgba(0,0,0,.22)')
    ctx.fillStyle = shade
    ctx.fillRect(px, py, pw, ph)
  } else {
    drawPetMark(ctx, px + pw / 2, py + ph / 2, 86, 'rgba(200,243,154,.72)')
  }
  ctx.restore()

  roundRect(ctx, px - 3, py - 3, pw + 6, ph + 6, 21)
  ctx.strokeStyle = foil(ctx, px - 3, py - 3, px + pw + 3, py + ph + 3)
  ctx.lineWidth = 1.5
  ctx.stroke()

  roundRect(ctx, px, py, pw, ph, 18)
  ctx.strokeStyle = 'rgba(255,255,255,.24)'
  ctx.lineWidth = 1
  ctx.stroke()

  // species plate under the portrait
  const species = petTypeOf(pet.emoji)
  const speciesLabel = species.toUpperCase()
  roundRect(ctx, px, 398, pw, 38, 12)
  ctx.fillStyle = 'rgba(200,243,154,.12)'
  ctx.fill()
  ctx.strokeStyle = 'rgba(200,243,154,.38)'
  ctx.lineWidth = 1.2
  ctx.stroke()
  ctx.fillStyle = LIME
  ctx.font = '800 11.5px ' + FONT
  tracked(ctx, speciesLabel, px + (pw - trackedWidth(ctx, speciesLabel, 2.2)) / 2, 422, 2.2)

  // name is the focal point; long names shrink before they ever clip
  let nameSize = 48
  ctx.font = '800 ' + nameSize + 'px ' + FONT_HEAD
  while (nameSize > 32 && ctx.measureText(pet.name).width > 630) {
    nameSize -= 2
    ctx.font = '800 ' + nameSize + 'px ' + FONT_HEAD
  }
  ctx.fillStyle = INK
  ctx.fillText(fit(ctx, pet.name, 630), 300, 166)

  // glass data panel: two columns, three rows
  const dx = 300
  const dy = 188
  const dw = innerRight - dx
  const dh = 248
  roundRect(ctx, dx, dy, dw, dh, 18)
  ctx.fillStyle = 'rgba(255,255,255,.065)'
  ctx.fill()
  ctx.strokeStyle = LINE
  ctx.lineWidth = 1.2
  ctx.stroke()

  const cardLine = (x0: number, y0: number, x1: number, y1: number) => {
    ctx.strokeStyle = 'rgba(255,255,255,.11)'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(x0, y0)
    ctx.lineTo(x1, y1)
    ctx.stroke()
  }
  cardLine(615, 208, 615, 416)
  cardLine(324, 271, 906, 271)
  cardLine(324, 353, 906, 353)

  const field = (
    label: string,
    value: string,
    x: number,
    y: number,
    maxWidth: number,
    size = 20,
  ) => {
    ctx.fillStyle = MUTE
    ctx.font = '800 9.5px ' + FONT
    tracked(ctx, label, x, y, 1.25)
    const text = value || '—'
    let current = size
    ctx.font = '700 ' + current + 'px ' + FONT
    while (current > 16 && ctx.measureText(text).width > maxWidth) {
      current -= 1
      ctx.font = '700 ' + current + 'px ' + FONT
    }
    ctx.fillStyle = INK
    ctx.fillText(fit(ctx, text, maxWidth), x, y + 27)
  }

  field('DATE OF BIRTH', fmt(pet.birthday), 326, 215, 269)
  field('BREED', pet.breed || '—', 641, 215, 265)
  field('SEX', pet.gender || '—', 326, 298, 269)
  field('MICROCHIP NO.', pet.microchip || 'Not set', 641, 298, 265, 19)
  field('AGE', pet.birthday ? age(pet.birthday) : '—', 326, 380, 269)
  field('ISSUED', fmt(today()), 641, 380, 265)

  // bottom glass panel: home, owner, contact and the small print
  const bx = left
  const by = 450
  const bw = innerRight - left
  const bh = 116
  roundRect(ctx, bx, by, bw, bh, 18)
  ctx.fillStyle = 'rgba(255,255,255,.055)'
  ctx.fill()
  ctx.strokeStyle = LINE
  ctx.lineWidth = 1.2
  ctx.stroke()

  cardLine(94, 508, 906, 508)

  const smallField = (
    label: string,
    value: string,
    x: number,
    y: number,
    maxWidth: number,
  ) => {
    ctx.fillStyle = MUTE
    ctx.font = '800 9.5px ' + FONT
    tracked(ctx, label, x, y, 1.25)
    const text = value || '—'
    let current = 19
    ctx.font = '700 ' + current + 'px ' + FONT
    while (current > 16 && ctx.measureText(text).width > maxWidth) {
      current -= 1
      ctx.font = '700 ' + current + 'px ' + FONT
    }
    ctx.fillStyle = INK
    ctx.fillText(fit(ctx, text, maxWidth), x, y + 22)
  }

  smallField('HOME ADDRESS', formatAddress(acct.address) || '—', 94, 473, 812)
  smallField('OWNER', acct.owner || 'Not set', 94, 530, 236)
  smallField('CONTACT', acct.phone || acct.email || 'Not set', 354, 530, 360)

  ctx.globalAlpha = 0.62
  ctx.fillStyle = INK
  ctx.font = '800 8px ' + FONT
  tracked(ctx, 'LOCAL DOCUMENT', 906, 535, 0.9, 'right')
  tracked(ctx, 'NOT AN OFFICIAL REGISTRY ID', 906, 550, 0.9, 'right')
  ctx.globalAlpha = 1

  // foil edge and a fine inner keyline
  roundRect(ctx, cx, cy, cw, ch, radius)
  ctx.strokeStyle = foil(ctx, cx, cy, cx + cw, cy + ch)
  ctx.lineWidth = 1.7
  ctx.stroke()

  roundRect(ctx, cx + 9, cy + 9, cw - 18, ch - 18, 22)
  ctx.strokeStyle = 'rgba(255,255,255,.1)'
  ctx.lineWidth = 1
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
