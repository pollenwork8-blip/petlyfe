import { chromium } from 'playwright-core'
const exe = '/workspace/homes/819b6fb42ff5e7457369ad80/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell'
const token = '87dc6e6e970f3a14'
const names = process.argv.slice(2)
const browser = await chromium.launch({ executablePath: exe })
const page = await browser.newPage({ viewport: { width: 1080, height: 1350 } })
for (const name of names) {
  await page.goto(`http://localhost:3000/s/${token}/posts/${name}.html`)
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(500)
  const box = await page.evaluate(() => {
    const phone = document.querySelector('.phone') || document.querySelector('.media')
    if (!phone) return null
    const img = phone.querySelector('img')
    const r = phone.getBoundingClientRect(), i = img.getBoundingClientRect()
    return { box: [Math.round(r.width), Math.round(r.height)], img: [Math.round(i.width), Math.round(i.height)], natural: [img.naturalWidth, img.naturalHeight] }
  })
  console.log(name, JSON.stringify(box))
  await page.screenshot({ path: `tmp/post-${name}.png`, clip: { x: 0, y: 0, width: 1080, height: 1350 } })
}
await browser.close()
