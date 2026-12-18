import { chromium } from 'playwright-core'
const exe = '/workspace/homes/819b6fb42ff5e7457369ad80/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell'
const browser = await chromium.launch({ executablePath: exe })
const page = await browser.newPage({ viewport: { width: 390, height: 900 }, deviceScaleFactor: 2 })
await page.goto('http://localhost:3000/s/87dc6e6e970f3a14/')
await page.waitForTimeout(1500)
const info = await page.evaluate(() => {
  const out = []
  document.querySelectorAll('.shot img, .strip img').forEach((img) => {
    const r = img.getBoundingClientRect()
    out.push({ cls: img.closest('.strip') ? 'strip' : 'shot', w: Math.round(r.width), h: Math.round(r.height) })
  })
  return { widths: [...new Set(out.map((o) => `${o.cls} ${o.w}x${o.h}`))], count: out.length }
})
console.log(JSON.stringify(info))
await page.screenshot({ path: 'tmp/index-390.png', fullPage: false })
await page.screenshot({ path: 'tmp/index-390-full.png', fullPage: true })
await browser.close()
