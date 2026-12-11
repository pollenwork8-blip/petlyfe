import type { AppState, Pet } from '../types'
import { age, fmt, today } from './format'
import { drawBrandMark } from './brandMark'
import { drawPetMark } from './petMark'
import { cardPdf, saveBlob } from './idCard'

// A4 portrait at 1000 × 1414 points of canvas space, exported at 2× for print.
const W = 1000
const H = 1414
const SCALE = 2

const INK = '#292D29'
const MUTE = '#5F665D'
const LINE = '#E3E9DC'
const ACCENT = '#145C42'
const CREAM = '#F7F7F2'
const SOFT = '#E5EDDF'
const ALERT = '#D9503A'

const FONT = 'Manrope, system-ui, -apple-system, "Segoe UI", sans-serif'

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

export function lostPosterFileName(pet: Pet): string {
  const slug =
    pet.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'pet'
  return 'petlyfe-lost-' + slug
}

/** Contact line for finders: the lost-pet phone first, then the account details. */
function contactOf(state: AppState): { phone: string; extra: string } {
  const { lost, acct } = state
  const phone = lost.phone || acct.phone
  const extra = [acct.owner ? 'Owner: ' + acct.owner : '', !phone && acct.email ? acct.email : '']
    .filter(Boolean)
    .join('  ·  ')
  return { phone, extra }
}

export async function drawLostPoster(
  canvas: HTMLCanvasElement,
  state: AppState,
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

  const pet = state.pet
  const lost = state.lost
  const { phone, extra } = contactOf(state)

  ctx.fillStyle = CREAM
  ctx.fillRect(0, 0, W, H)

  roundRect(ctx, 28, 28, W - 56, H - 56, 32)
  ctx.fillStyle = '#FFFFFF'
  ctx.fill()

  // header
  ctx.save()
  roundRect(ctx, 28, 28, W - 56, H - 56, 32)
  ctx.clip()
  ctx.fillStyle = ACCENT
  ctx.fillRect(28, 28, W - 56, 150)
  ctx.restore()

  const marked = await drawBrandMark(ctx, 70, 52, 34)
  ctx.fillStyle = '#FFFFFF'
  if (!marked) {
    ctx.font = '800 30px ' + FONT
    ctx.fillText('PetLyfe', 70, 84)
  }
  ctx.font = '800 40px ' + FONT
  ctx.fillText('MISSING PET', 70, 128)

  ctx.textAlign = 'right'
  ctx.font = '600 15px ' + FONT
  ctx.fillText(fmt(today()), W - 70, 100)
  ctx.textAlign = 'left'

  // photo, or the paw mark when there is none
  const px = 70
  const py = 226
  const ps = 322
  ctx.save()
  roundRect(ctx, px, py, ps, ps, 24)
  ctx.clip()
  ctx.fillStyle = SOFT
  ctx.fillRect(px, py, ps, ps)
  const photo = pet.photo ? await loadImage(pet.photo.data) : null
  if (photo) {
    const ratio = Math.max(ps / photo.width, ps / photo.height)
    const dw = photo.width * ratio
    const dh = photo.height * ratio
    ctx.drawImage(photo, px + (ps - dw) / 2, py + (ps - dh) / 2, dw, dh)
  } else {
    drawPetMark(ctx, px + ps / 2, py + ps / 2, 150, INK)
  }
  ctx.restore()

  // name + identity, beside the photo
  const colX = 430
  const colW = 498
  ctx.fillStyle = ALERT
  ctx.font = '800 18px ' + FONT
  ctx.fillText('PLEASE HELP ME GET HOME', colX, 262)

  ctx.fillStyle = INK
  ctx.font = '800 62px ' + FONT
  const nameLines = wrap(ctx, pet.name, colW, 2)
  let y = 340
  for (const line of nameLines) {
    ctx.fillText(line, colX, y)
    y += 68
  }

  ctx.fillStyle = MUTE
  ctx.font = '600 23px ' + FONT
  const subtitle =
    [pet.breed, pet.gender, age(pet.birthday)].filter(Boolean).join('  ·  ') || 'Companion animal'
  for (const line of wrap(ctx, subtitle, colW, 2)) {
    ctx.fillText(line, colX, y + 6)
    y += 32
  }

  const divider = (at: number) => {
    ctx.strokeStyle = LINE
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.moveTo(70, at)
    ctx.lineTo(W - 70, at)
    ctx.stroke()
  }

  divider(600)

  const field = (
    label: string,
    value: string,
    x: number,
    top: number,
    maxWidth: number,
    size = 28,
  ) => {
    ctx.fillStyle = MUTE
    ctx.font = '700 14px ' + FONT
    ctx.fillText(label.toUpperCase(), x, top)
    ctx.fillStyle = INK
    ctx.font = '600 ' + size + 'px ' + FONT
    ctx.fillText(fit(ctx, value, maxWidth), x, top + 38)
  }

  field('Microchip', pet.microchip || 'Not recorded', 70, 648, 400)
  field(
    'Reward',
    lost.reward ? 'R' + Number(lost.reward).toLocaleString('en-ZA') : 'None offered',
    520,
    648,
    410,
  )
  field('Last seen', lost.last || 'Not recorded', 70, 750, 790)

  // A map link only appears when one was actually saved; no placeholder text.
  const hasPin = Boolean(lost.pin)
  if (hasPin) field('Map pin', 'maps.google.com/?q=' + lost.pin, 70, 828, 790, 22)

  divider(hasPin ? 878 : 850)

  // call to action
  const cta = hasPin ? 940 : 912

  ctx.fillStyle = INK
  ctx.font = '800 34px ' + FONT
  ctx.fillText(fit(ctx, 'If you see ' + pet.name + ', please call', W - 140), 70, cta)

  if (phone) {
    ctx.fillStyle = ACCENT
    ctx.font = '800 64px ' + FONT
    ctx.fillText(fit(ctx, phone, W - 140), 70, cta + 80)
  } else {
    ctx.fillStyle = ALERT
    ctx.font = '800 30px ' + FONT
    ctx.fillText('No contact number saved for this account', 70, cta + 68)
  }

  if (extra) {
    ctx.fillStyle = MUTE
    ctx.font = '600 22px ' + FONT
    ctx.fillText(fit(ctx, extra, W - 140), 70, cta + 124)
  }

  ctx.fillStyle = MUTE
  ctx.font = '600 21px ' + FONT
  ctx.fillText('Please share in your suburb, estate and neighbourhood groups.', 70, cta + 180)

  ctx.fillStyle = ACCENT
  ctx.font = '800 22px ' + FONT
  ctx.fillText('Thank you for looking out for ' + pet.name + '.', 70, cta + 222)

  // footer
  divider(1200)
  ctx.fillStyle = MUTE
  ctx.font = '600 15px ' + FONT
  ctx.fillText(fit(ctx, 'PetLyfe · ID ' + (pet.cardNo || '—'), 460), 70, 1244)
  ctx.textAlign = 'right'
  ctx.fillText('Poster ready to print — works offline', W - 70, 1244)
  ctx.textAlign = 'left'
}

function toJpeg(canvas: HTMLCanvasElement): Promise<{ jpeg: Uint8Array; width: number; height: number }> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Could not render the poster'))
          return
        }
        void blob.arrayBuffer().then((buffer) =>
          resolve({ jpeg: new Uint8Array(buffer), width: canvas.width, height: canvas.height }),
        )
      },
      'image/jpeg',
      0.92,
    )
  })
}

/** Renders the poster and returns it as a one-page A4 PDF. No network involved. */
export async function lostPosterPdf(state: AppState): Promise<Blob> {
  const canvas = document.createElement('canvas')
  await drawLostPoster(canvas, state)
  const { jpeg, width, height } = await toJpeg(canvas)
  return cardPdf(jpeg, width, height)
}

export async function downloadLostPoster(state: AppState): Promise<void> {
  const pdf = await lostPosterPdf(state)
  saveBlob(pdf, lostPosterFileName(state.pet) + '.pdf')
}
