import type { Account, Claim, FileData, Pet } from '../types'
import { activeRules, amountOf, claimDaysLeft, claimDueDate, ruleReady } from './claimRules'
import { fileUrl } from './fileStore'
import { age, fmt, today } from './format'

// A4 portrait in canvas points, exported at 2× for print.
const W = 1000
const H = 1414
const SCALE = 2

const INK = '#292D29'
const MUTE = '#5F665D'
const LINE = '#E3E9DC'
const ACCENT = '#145C42'
const CREAM = '#F7F7F2'
const ALERT = '#B23A26'

const FONT = 'Manrope, system-ui, -apple-system, "Segoe UI", sans-serif'
const FONT_HEAD = '"Bricolage Grotesque", Manrope, system-ui, sans-serif'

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
    image.crossOrigin = 'anonymous'
    image.onload = () => resolve(image)
    image.onerror = () => resolve(null)
    image.src = src
  })
}

function toJpeg(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Could not draw the page'))
          return
        }
        void blob.arrayBuffer().then((buffer) => resolve(new Uint8Array(buffer)))
      },
      'image/jpeg',
      0.92,
    )
  })
}

/** The address to load a saved file from: a public image, or a fresh signed link. */
async function srcOf(file: FileData): Promise<string | null> {
  if (!file) return null
  return fileUrl(file)
}

function money(claim: Claim): string {
  const value = amountOf(claim)
  if (!value) return 'Not filled in'
  return 'R ' + value.toLocaleString('en-ZA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

function daysLabel(claim: Claim): string {
  const left = claimDaysLeft(claim)
  if (left === null) return 'No treatment date'
  if (left < 0) return 'Window closed ' + Math.abs(left) + ' days ago'
  if (left === 0) return 'Last day is today'
  return left + (left === 1 ? ' day left' : ' days left')
}

/** Page one: who the claim is for, the visit facts and the checklist. */
async function summaryCanvas(claim: Claim, pet: Pet, acct: Account): Promise<HTMLCanvasElement> {
  if (document.fonts) {
    try {
      await document.fonts.ready
    } catch {
      /* fall back to system fonts */
    }
  }

  const canvas = document.createElement('canvas')
  canvas.width = W * SCALE
  canvas.height = H * SCALE
  const ctx = canvas.getContext('2d')
  if (!ctx) return canvas

  ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0)
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'

  ctx.fillStyle = CREAM
  ctx.fillRect(0, 0, W, H)

  roundRect(ctx, 28, 28, W - 56, H - 56, 28)
  ctx.fillStyle = '#FFFFFF'
  ctx.fill()

  ctx.save()
  roundRect(ctx, 28, 28, W - 56, H - 56, 28)
  ctx.clip()
  ctx.fillStyle = ACCENT
  ctx.fillRect(28, 28, W - 56, 150)
  ctx.restore()

  ctx.fillStyle = '#FFFFFF'
  ctx.font = '800 34px ' + FONT_HEAD
  ctx.fillText('Insurance claim packet', 70, 96)
  ctx.font = '600 15px ' + FONT
  ctx.globalAlpha = 0.85
  ctx.fillText(fit(ctx, pet.name.trim() || 'Pet', 420), 70, 126)
  ctx.globalAlpha = 1

  ctx.textAlign = 'right'
  ctx.font = '600 15px ' + FONT
  ctx.globalAlpha = 0.85
  ctx.fillText('Made on ' + fmt(today()), W - 70, 126)
  ctx.globalAlpha = 1
  ctx.textAlign = 'left'

  let y = 226

  // the pet block
  ctx.fillStyle = MUTE
  ctx.font = '800 11px ' + FONT
  ctx.fillText('THE PET', 70, y)
  ctx.fillStyle = INK
  ctx.font = '800 34px ' + FONT_HEAD
  ctx.fillText(fit(ctx, pet.name.trim() || 'Pet', W - 140), 70, y + 36)
  ctx.fillStyle = MUTE
  ctx.font = '600 16px ' + FONT
  const petLine = [
    pet.breed,
    pet.gender,
    pet.birthday ? age(pet.birthday) : '',
    pet.microchip ? 'Microchip ' + pet.microchip : 'No microchip saved',
  ]
    .filter(Boolean)
    .join('  ·  ')
  ctx.fillText(fit(ctx, petLine, W - 140), 70, y + 62)
  y += 104

  const divider = (at: number) => {
    ctx.strokeStyle = LINE
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.moveTo(70, at)
    ctx.lineTo(W - 70, at)
    ctx.stroke()
  }

  divider(y)
  y += 26

  // visit and claim facts, two columns
  const facts: [string, string][] = [
    ['INSURER', claim.insurer || 'Not filled in'],
    ['POLICY NUMBER', claim.policy || 'Not filled in'],
    ['TREATMENT DATE', claim.treatmentDate ? fmt(claim.treatmentDate) : 'Not filled in'],
    ['FIRST SYMPTOMS', claim.symptomDate ? fmt(claim.symptomDate) : 'Not filled in'],
    ['VISIT TYPE', claim.visitType],
    ['CLAIM AMOUNT', money(claim)],
    ['PAID BY', claim.paidBy === 'owner' ? 'Owner paid the vet' : 'Vet claims directly'],
    ['PRESCRIPTION', claim.meds ? 'Included in the claim' : 'None'],
    ['PRACTICE', claim.practice || 'Not filled in'],
    ['VET REGISTRATION', claim.vetReg || 'Not filled in'],
    ['PRE-AUTHORISATION', claim.preauth || 'Not needed or not filled in'],
    ['SUBMIT BY', (claimDueDate(claim) ? fmt(claimDueDate(claim) as string) : '—') + ' · ' + daysLabel(claim)],
  ]

  ctx.font = '600 16px ' + FONT
  const colW = (W - 140 - 30) / 2
  facts.forEach(([label, value], index) => {
    const col = index % 2
    const row = Math.floor(index / 2)
    const x = 70 + col * (colW + 30)
    const top = y + row * 74
    ctx.fillStyle = MUTE
    ctx.font = '800 10px ' + FONT
    ctx.fillText(label, x, top)
    ctx.fillStyle = INK
    ctx.font = '700 17px ' + FONT
    ctx.fillText(fit(ctx, value, colW), x, top + 26)
    ctx.fillStyle = MUTE
    ctx.font = '600 13px ' + FONT
    const sub = index === 11 ? '' : ''
    if (sub) ctx.fillText(sub, x, top + 48)
  })
  y += Math.ceil(facts.length / 2) * 74 + 6

  divider(y)
  y += 30

  // the checklist
  ctx.fillStyle = MUTE
  ctx.font = '800 11px ' + FONT
  ctx.fillText('DOCUMENT CHECKLIST', 70, y)
  y += 26

  for (const rule of activeRules(claim)) {
    const ready = ruleReady(claim, rule)
    const required = rule.required(claim)
    ctx.strokeStyle = ready ? ACCENT : LINE
    ctx.lineWidth = 2
    roundRect(ctx, 70, y - 13, 18, 18, 5)
    if (ready) {
      ctx.fillStyle = ACCENT
      ctx.fill()
    } else {
      ctx.stroke()
    }

    ctx.fillStyle = INK
    ctx.font = '700 17px ' + FONT
    const suffix = required ? '' : ' (recommended)'
    ctx.fillText(fit(ctx, rule.label + suffix, W - 260), 100, y)
    ctx.fillStyle = ready ? ACCENT : ALERT
    ctx.font = '700 13px ' + FONT
    ctx.textAlign = 'right'
    ctx.fillText(ready ? 'Included' : required ? 'Still needed' : 'Recommended', W - 70, y)
    ctx.textAlign = 'left'
    y += 42
  }

  if (claim.symptomDate) {
    y += 4
    ctx.fillStyle = MUTE
    ctx.font = '600 13px ' + FONT
    const note = wrap(
      ctx,
      'The first date symptoms appeared helps the insurer check waiting periods and pre-existing conditions.',
      W - 140,
      2,
    )
    for (const line of note) {
      ctx.fillText(line, 70, y)
      y += 19
    }
  }

  divider(H - 130)
  ctx.fillStyle = MUTE
  ctx.font = '600 13px ' + FONT
  ctx.fillText(
    fit(ctx, 'Owner: ' + (acct.owner || 'Not set') + '  ·  ' + (acct.email || acct.phone || ''), W - 140),
    70,
    H - 98,
  )
  ctx.fillText(
    fit(ctx, 'PetLyfe claim packet · pages after this one hold the saved documents', W - 140),
    70,
    H - 78,
  )

  return canvas
}

/** Page for one saved image: fitted on white, with its name at the top. */
async function imageCanvas(src: string, name: string): Promise<HTMLCanvasElement | null> {
  const image = await loadImage(src)
  if (!image) return null
  const canvas = document.createElement('canvas')
  canvas.width = W * SCALE
  canvas.height = H * SCALE
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0)
  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(0, 0, W, H)
  ctx.fillStyle = INK
  ctx.font = '700 16px ' + FONT
  ctx.fillText(fit(ctx, name, W - 140), 70, 70)

  const boxTop = 96
  const boxH = H - 96 - 50
  const ratio = Math.min((W - 140) / image.width, boxH / image.height)
  const dw = image.width * ratio
  const dh = image.height * ratio
  ctx.drawImage(image, 70 + (W - 140 - dw) / 2, boxTop + (boxH - dh) / 2, dw, dh)
  return canvas
}

/** Many JPEG pages in one PDF, each page matching its picture's shape. */
function pagesPdf(pages: { jpeg: Uint8Array; width: number; height: number }[]): Blob {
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

  const count = Math.max(pages.length, 1)
  const kids = pages.map((_, index) => 3 + index * 3 + ' 0 R').join(' ')

  push('%PDF-1.4\n')
  object(1, '<< /Type /Catalog /Pages 2 0 R >>')
  object(2, '<< /Type /Pages /Kids [' + kids + '] /Count ' + count + ' >>')

  pages.forEach((page, index) => {
    const pageId = 3 + index * 3
    const imageId = pageId + 1
    const contentId = pageId + 2
    const pageW = 595
    const pageH = Math.round(((pageW * page.height) / page.width) * 100) / 100
    object(
      pageId,
      '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' +
        pageW +
        ' ' +
        pageH +
        '] /Resources << /XObject << /Im0 ' +
        imageId +
        ' 0 R >> >> /Contents ' +
        contentId +
        ' 0 R >>',
    )
    object(
      imageId,
      '<< /Type /XObject /Subtype /Image /Width ' +
        page.width +
        ' /Height ' +
        page.height +
        ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' +
        page.jpeg.length +
        ' >>',
      page.jpeg,
    )
    const content = encoder.encode('q ' + pageW + ' 0 0 ' + pageH + ' 0 0 cm /Im0 Do Q')
    object(contentId, '<< /Length ' + content.length + ' >>', content)
  })

  const size = 3 + pages.length * 3
  const startXref = length
  push('xref\n0 ' + size + '\n0000000000 65535 f \n')
  for (let id = 1; id < size; id++) push(String(offsets[id]).padStart(10, '0') + ' 00000 n \n')
  push('trailer\n<< /Size ' + size + ' /Root 1 0 R >>\nstartxref\n' + startXref + '\n%%EOF\n')

  return new Blob(chunks, { type: 'application/pdf' })
}

export type ClaimPacket = {
  blob: Blob
  /** Documents in the PDF, by name. */
  included: string[]
  /** Documents the owner must send next to the PDF: a PDF file cannot hold them. */
  separate: string[]
}

/**
 * Builds the packet: the summary page, then one page per saved photo. A saved
 * PDF document cannot be placed inside this PDF, so its name is listed and the
 * owner sends it with the packet.
 */
export async function claimPacketPdf(
  claim: Claim,
  pet: Pet,
  acct: Account,
): Promise<ClaimPacket> {
  const pages: { jpeg: Uint8Array; width: number; height: number }[] = []
  const included: string[] = []
  const separate: string[] = []

  const summary = await summaryCanvas(claim, pet, acct)
  pages.push({ jpeg: await toJpeg(summary), width: summary.width, height: summary.height })

  for (const rule of activeRules(claim)) {
    const file = claim.itemFiles[rule.id]
    if (!file) continue
    if (!file.type.startsWith('image/')) {
      separate.push(file.name || rule.label)
      continue
    }
    const src = await srcOf(file)
    if (!src) {
      separate.push(file.name || rule.label)
      continue
    }
    const page = await imageCanvas(src, rule.label + ' · ' + file.name)
    if (!page) {
      separate.push(file.name || rule.label)
      continue
    }
    pages.push({ jpeg: await toJpeg(page), width: page.width, height: page.height })
    included.push(file.name || rule.label)
  }

  return { blob: pagesPdf(pages), included, separate }
}
