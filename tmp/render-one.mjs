import { chromium } from 'playwright-core'
const exe = '/workspace/homes/819b6fb42ff5e7457369ad80/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell'
const browser = await chromium.launch({ executablePath: exe })
const page = await browser.newPage({ viewport: { width: 1080, height: 1350 }, deviceScaleFactor: 1 })
for (const name of process.argv.slice(2)) {
  await page.goto(`http://localhost:3000/s/87dc6e6e970f3a14/posts/${name}.html`)
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(250)
  await page.screenshot({ path: `social/exports/${name}.png`, clip: { x: 0, y: 0, width: 1080, height: 1350 } })
  console.log('rendered', name)
}
await browser.close()
