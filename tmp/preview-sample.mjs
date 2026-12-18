import { chromium } from 'playwright-core'
import path from 'node:path'
const files = process.argv.slice(2)
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1080, height: 1350 }, deviceScaleFactor: 1 })
for (const f of files) {
  await page.goto('file://' + path.resolve(f), { waitUntil: 'networkidle' })
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(200)
  const info = await page.evaluate(() => {
    const d = document.documentElement
    return { scrollH: d.scrollHeight, scrollW: d.scrollWidth }
  })
  const out = 'tmp/preview/' + path.basename(f, '.html') + '.png'
  await page.screenshot({ path: out, clip: { x: 0, y: 0, width: 1080, height: 1350 } })
  console.log(out, JSON.stringify(info))
}
await browser.close()
