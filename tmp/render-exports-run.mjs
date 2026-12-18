// Screenshot every social card at 1080 × 1350, straight from its page.
import { chromium } from 'playwright-core'
import { readdir } from 'node:fs/promises'
import path from 'node:path'

const browser = await chromium.launch({ executablePath: '/workspace/homes/819b6fb42ff5e7457369ad80/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell' })
const page = await browser.newPage({ viewport: { width: 1080, height: 1350 }, deviceScaleFactor: 1 })

const jobs = []
for (const dir of ['posts', 'carousels']) {
  for (const name of await readdir(path.join('social', dir))) {
    if (name.endsWith('.html')) jobs.push({ dir, name })
  }
}

let done = 0
for (const { dir, name } of jobs) {
  const file = path.resolve('social', dir, name)
  await page.goto('file://' + file, { waitUntil: 'networkidle' })
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(120)
  await page.screenshot({
    path: path.join('social', 'exports', name.replace(/\.html$/, '.png')),
    clip: { x: 0, y: 0, width: 1080, height: 1350 },
  })
  done++
  if (done % 20 === 0) console.log('rendered', done, 'of', jobs.length)
}
await browser.close()
console.log('RENDERED=' + done)
