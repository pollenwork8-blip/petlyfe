// Downloads up to N photos from each venue's own website into a folder under
// public/, so the app shows the venue's real photos. Prints a report and writes
// a credits file. Not committed; run by hand.
import { mkdir, writeFile, stat } from 'node:fs/promises'
import { createWriteStream } from 'node:fs'
import { Readable } from 'node:stream'
import path from 'node:path'

const UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122 Safari/537.36'

const VENUES = JSON.parse(process.argv[2])
const WANT = Number(process.argv[3] || 4)

const BAD = /logo|icon|favicon|sprite|avatar|placeholder|spinner|loader|badge|arrow|payment|visa|mastercard|whatsapp|facebook|instagram|tiktok|twitter|x\.com|google|waze|map|pin\.|flag|separator|divider|pattern|bg-|background/i

const abs = (u, base) => {
  try {
    return new URL(u.replace(/&amp;/g, '&'), base).href
  } catch {
    return null
  }
}

const key = (u) => {
  const file = decodeURIComponent(u.split('?')[0]).split('/').pop() || u
  return file
    .toLowerCase()
    .replace(/\.(jpe?g|png|webp|avif)$/i, '')
    .replace(/[-_]\d{2,4}x\d{2,4}$/, '')
    .replace(/[-_]scaled$/, '')
    .replace(/[-_]\d{2,4}$/, '')
}

async function pageImages(page) {
  const res = await fetch(page, { headers: { 'user-agent': UA, accept: 'text/html' } })
  if (!res.ok) throw new Error('HTTP ' + res.status)
  const html = await res.text()
  const out = new Set()
  const push = (u) => {
    const a = abs(u, page)
    if (!a) return
    if (!/\.(jpe?g|png|webp|avif)(\?|$)/i.test(a)) return
    if (BAD.test(a)) return
    out.add(a)
  }
  for (const m of html.matchAll(/srcset=["']([^"']+)["']/gi)) {
    const parts = m[1].split(',').map((s) => s.trim().split(/\s+/)[0])
    // prefer the middle of the srcset: big enough, not the heaviest
    const pick = parts[Math.min(parts.length - 1, 1)] || parts[0]
    if (pick) push(pick)
  }
  for (const m of html.matchAll(/<img[^>]+src=["']([^"']+)["']/gi)) {
    if (/\bdata:/.test(m[1])) continue
    push(m[1])
  }
  for (const m of html.matchAll(/og:image["'][^>]+content=["']([^"']+)["']/gi)) push(m[1])
  for (const m of html.matchAll(/content=["']([^"']+)["'][^>]+og:image/gi)) push(m[1])
  for (const m of html.matchAll(/<\/style>|<style[^>]*>([\s\S]*?)<\/style>/gi)) {
    for (const u of m[1].matchAll(/url\(["']?([^"')]+\.(?:jpe?g|png|webp))["']?\)/gi)) push(u[1])
  }
  for (const m of html.matchAll(/data-(?:src|image|bg)=["']([^"']+)["']/gi)) push(m[1])
  return [...out]
}

function isImage(buf) {
  if (buf.length < 12) return false
  const b = buf
  if (b[0] === 0xff && b[1] === 0xd8) return true
  if (b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP') return true
  if (b[0] === 0x89 && b.subarray(1, 4).toString() === 'PNG') return true
  return false
}

function jpegSize(buf) {
  let i = 2
  while (i < buf.length) {
    if (buf[i] !== 0xff) {
      i++
      continue
    }
    const marker = buf[i + 1]
    const len = buf.readUInt16BE(i + 2)
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { h: buf.readUInt16BE(i + 5), w: buf.readUInt16BE(i + 7) }
    }
    i += 2 + len
  }
  return null
}

const report = []
for (const v of VENUES) {
  const entry = { id: v.id, site: v.site, saved: [], failed: [] }
  let urls = []
  const pages = Array.isArray(v.site) ? v.site : [v.site]
  for (const p of pages) {
    try {
      urls.push(...(await pageImages(p)))
    } catch (e) {
      entry.failed.push(p + ' ' + e.message)
    }
  }
  const seen = new Set()
  const uniq = []
  for (const u of urls) {
    const k = key(u)
    if (seen.has(k)) continue
    seen.add(k)
    uniq.push(u)
  }
  const dir = path.join('public/home/' + (v.dir || 'places'), v.id)
  await mkdir(dir, { recursive: true })
  for (const u of uniq) {
    if (entry.saved.length >= WANT) break
    try {
      const res = await fetch(u, { headers: { 'user-agent': UA, referer: pages[0] } })
      if (!res.ok) continue
      const len = Number(res.headers.get('content-length') || 0)
      if (len > 1_600_000) continue
      const buf = Buffer.from(await res.arrayBuffer())
      if (buf.length < 25_000 || buf.length > 1_100_000) continue
      if (!isImage(buf)) continue
      const size = jpegSize(buf)
      if (size && (size.w < 500 || size.h < 300)) continue
      const ext = /\.png(\?|$)/i.test(u) ? 'png' : /\.webp(\?|$)/i.test(u) ? 'webp' : 'jpg'
      const name = String(entry.saved.length + 1) + '.' + ext
      await writeFile(path.join(dir, name), buf)
      entry.saved.push({ file: name, from: u, kb: Math.round(buf.length / 1024), size })
    } catch {
      /* skip this image */
    }
  }
  report.push(entry)
  console.log(
    entry.id.padEnd(26),
    entry.saved.length + '/' + WANT,
    entry.saved.map((s) => s.kb + 'k' + (s.size ? ' ' + s.size.w + 'x' + s.size.h : '')).join(' '),
    entry.failed.length ? 'ERR ' + entry.failed.join(' | ') : '',
  )
}
await writeFile('tmp/photos-report.json', JSON.stringify(report, null, 2))
