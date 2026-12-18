import { chromium } from 'playwright-core'
const exe = '/workspace/homes/819b6fb42ff5e7457369ad80/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell'
const browser = await chromium.launch({ executablePath: exe })
const page = await browser.newPage({ viewport: { width: 1280, height: 950 } })
await page.goto('http://localhost:3000/s/87dc6e6e970f3a14/index.html')
await page.evaluate(() => document.fonts.ready)
await page.waitForTimeout(400)
await page.evaluate(() => document.querySelector('#calendar').scrollIntoView())
await page.waitForTimeout(300)
await page.screenshot({ path: 'tmp/cal-rmlaunch.png' })
await page.evaluate(() => document.querySelector('#downloads').scrollIntoView())
await page.waitForTimeout(300)
await page.screenshot({ path: 'tmp/dl-rmlaunch.png' })
for (const id of ['p-01-walk', 'p-06-corgi', 'p-07-hello']) {
  await page.goto('http://localhost:3000/s/87dc6e6e970f3a14/posts/' + id + '.html')
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(250)
  await page.screenshot({ path: 'tmp/' + id + '-new.png' })
}
await browser.close()
console.log('shots ok')
