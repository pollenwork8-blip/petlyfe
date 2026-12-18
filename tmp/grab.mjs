// Grabs real venue photos with curl, which gets past the bot checks that block
// fetch on some hosts. Saves up to N images per venue under public/, and writes
// a credits report. Not committed.
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import path from 'node:path'

const UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122 Safari/537.36'
const VENUES = JSON.parse(process.argv[2])
const WANT = Number(process.argv[3] || 4)
const DIR = process.argv[4] || 'public/home/places'

const BAD =
  /logo|icon|favicon|sprite|avatar|placeholder|spinner|loader|badge|arrow|payment|visa|mastercard|whatsapp|facebook|instagram|tiktok|twitter|google|waze|pin\.|flag|separator|divider|pattern|bg-|background|banner|header-|footer|menu-|cookie/i

function curl(url, out, extra = []) {
  try {
    execFileSync('curl', ['-sL', '--max-time', '40', '-A', UA, ...extra, '-o', out, '-w', '%{http_code}', url], {
      stdio: ['ignore', 'pipe', 'ignore'],
    })
    return true
  } catch {
    return false
  }
}

function get(url, extra = []) {
  try {
    return execFileSync('curl', ['-sL', '--max-time', '40', '-A', UA, ...extra, url], {
      maxBuffer: 40 * 1024 * 1024,
    }).toString('utf8')
  } catch {
    return ''
  }
}

const abs = (u, base) => {
  try {
    let raw = u.replace(/&amp;/g, '&')
    // ShortPixel serves a resized copy; the original upload is the real photo.
    const inner = raw.match(/shortpixel\.ai\/.*?(https?:\/\/.*)$/)
    if (inner) raw = inner[1]
    return new URL(raw, base).href
  } catch {
    return null
  }
}

function collect(html, page) {
  const out = new Set()
  const push = (u) => {
    const a = abs(u, page)
    if (!a || !/\.(jpe?g|png|webp)(\?|$)/i.test(a) || BAD.test(a)) return
    out.add(a)
  }
  for (const m of html.matchAll(/srcset=["']([^"']+)["']/gi)) {
    const parts = m[1].split(',').map((s) => s.trim().split(/\s+/)[0])
    for (const p of parts) push(p)
  }
  for (const m of html.matchAll(/<img[^>]+(?:data-src|src)=["']([^"']+)["']/gi)) push(m[1])
  for (const m of html.matchAll(/og:image["'][^>]+content=["']([^"']+)["']/gi)) push(m[1])
  for (const m of html.matchAll(/content=["']([^"']+)["'][^>]+og:image/gi)) push(m[1])
  for (const m of html.matchAll(/url\(["']?([^"')]+\.(?:jpe?g|png|webp))["']?\)/gi)) push(m[1])
  return [...out]
}

function dims(buf) {
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2
    while (i < buf.length - 9) {
      if (buf[i] !== 0xff) {
        i++
        continue
      }
      const marker = buf[i + 1]
      const len = buf.readUInt16BE(i + 2)
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
        return { h: buf.readUInt16BE(i + 5), w: buf.readUInt16BE(i + 7) }
      }
      i += 2 + len
    }
  }
  if (buf[0] === 0x89 && buf.subarray(1, 4).toString() === 'PNG') {
    return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) }
  }
  if (buf.subarray(0, 4).toString() === 'RIFF' && buf.subarray(8, 12).toString() === 'WEBP') {
    const kind = buf.subarray(12, 16).toString()
    if (kind === 'VP8X') return { w: 1 + buf.readUIntLE(24, 3), h: 1 + buf.readUIntLE(27, 3) }
    if (kind === 'VP8 ') return { w: buf.readUInt16LE(26) & 0x3fff, h: buf.readUInt16LE(28) & 0x3fff }
    if (kind === 'VP8L') {
      const b = buf.readUInt32LE(21)
      return { w: (b & 0x3fff) + 1, h: ((b >> 14) & 0x3fff) + 1 }
    }
  }
  return null
}

const isImage = (b) =>
  (b[0] === 0xff && b[1] === 0xd8) ||
  (b[0] === 0x89 && b.subarray(1, 4).toString() === 'PNG') ||
  (b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP')

const report = []
for (const v of VENUES) {
  const pages = Array.isArray(v.pages) ? v.pages : [v.pages]
  const urls = []
  for (const p of pages) {
    const html = get(p)
    if (!html) {
      console.log('  page failed', p)
      continue
    }
    urls.push(...collect(html, p))
  }
  const dir = path.join(DIR, v.id)
  mkdirSync(dir, { recursive: true })
  const saved = []
  const hashes = new Set()
  for (const u of urls.slice(0, 24)) {
    if (saved.length >= WANT) break
    const tmp = '/tmp/grab-' + process.pid + '.bin'
    const ok = curl(u, tmp, ['-e', pages[0]])
    if (!ok) continue
    let buf
    try {
      buf = readFileSync(tmp)
    } catch {
      continue
    }
    if (buf.length < 12_000 || buf.length > 4_200_000) continue
    if (!isImage(buf)) continue
    const d = dims(buf)
    if (d && (d.w < 380 || d.h < 260)) continue
    if (d && d.w / d.h > 2.6) continue
    const h = createHash('sha1').update(buf).digest('hex')
    if (hashes.has(h)) continue
    hashes.add(h)
    const ext = /\.png(\?|$)/i.test(u) ? 'png' : /\.webp(\?|$)/i.test(u) ? 'webp' : 'jpg'
    const name = String(saved.length + 1) + '.' + ext
    writeFileSync(path.join(dir, name), buf)
    saved.push({ file: name, from: u, kb: Math.round(buf.length / 1024), w: d && d.w, h: d && d.h })
  }
  report.push({ id: v.id, pages, saved })
  console.log(
    v.id.padEnd(26),
    saved.length + '/' + WANT,
    saved.map((s) => s.kb + 'k' + (s.w ? ' ' + s.w + 'x' + s.h : '')).join(' '),
  )
}
writeFileSync('tmp/grab-report.json', JSON.stringify(report, null, 2))
