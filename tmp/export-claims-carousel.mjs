#!/usr/bin/env node
/** One-off export of the claims carousel to social/exports, 1080 × 1350. */
import { chromium } from 'playwright-core'
import { resolve } from 'node:path'

const browser = await chromium.launch()
const page = await browser.newPage({
  viewport: { width: 1080, height: 1350 },
  deviceScaleFactor: 1,
})

for (const n of [1, 2, 3, 4, 5, 6, 7]) {
  const num = String(n).padStart(2, '0')
  const file = resolve('social/carousels', `car-claims-${num}.html`)
  await page.goto('file://' + file, { waitUntil: 'load' })
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(300)
  const check = await page.evaluate(() => {
    const imgs = Array.from(document.querySelectorAll('.media img'))
    const foot = document.querySelector('.foot')
    const last = document.querySelector('.ticks li:last-child')
    return {
      imgsOk: imgs.every((im) => im.complete && im.naturalWidth > 0),
      scroll: document.documentElement.scrollHeight,
      footBottom: foot ? Math.round(foot.getBoundingClientRect().bottom) : null,
      lastTickBottom: last ? Math.round(last.getBoundingClientRect().bottom) : null,
    }
  })
  await page.screenshot({
    path: `social/exports/car-claims-${num}.png`,
    clip: { x: 0, y: 0, width: 1080, height: 1350 },
  })
  console.log(num, JSON.stringify(check))
}

await browser.close()
