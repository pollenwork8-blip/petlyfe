// Re-render the carousel slides that use app screens, at 1080 × 1350, and
// update both the social exports (PNG) and the live copy (JPG).
import { chromium } from 'playwright-core'
import { readdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'

const EXE =
  '/workspace/homes/819b6fb42ff5e7457369ad80/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell'
const LIVE = path.join('public', 's', '87dc6e6e970f3a14', 'exports')

const names = (await readdir('social/carousels'))
  .filter((name) => name.endsWith('.html'))
  .sort()
const affected = []
for (const name of names) {
  const html = await readFile(path.join('social', 'carousels', name), 'utf8')
  if (/screens\/[a-z-]+\.png/.test(html)) affected.push(name)
}
console.log('re-rendering', affected.length, 'slides')

const browser = await chromium.launch({ executablePath: EXE })
const page = await browser.newPage({ viewport: { width: 1080, height: 1350 }, deviceScaleFactor: 1 })
await page.emulateMedia({ reducedMotion: 'reduce' })

for (const name of affected) {
  const file = path.resolve('social', 'carousels', name)
  await page.goto('file://' + file, { waitUntil: 'networkidle' })
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(160)
  const base = name.replace(/\.html$/, '')
  const png = path.join('social', 'exports', base + '.png')
  await page.screenshot({ path: png, clip: { x: 0, y: 0, width: 1080, height: 1350 } })
  await sharp(png).jpeg({ quality: 82, mozjpeg: true }).toFile(path.join(LIVE, base + '.jpg'))
  console.log('rendered', base)
}
await browser.close()
