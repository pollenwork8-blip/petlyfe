// Loads the homepage from the dev server and records where the visit lands.
import { chromium } from 'playwright-core'

const browser = await chromium.launch({
  executablePath:
    '/workspace/homes/819b6fb42ff5e7457369ad80/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell',
})
const page = await browser.newPage({ viewport: { width: 390, height: 844 } })

for (const start of [
  'http://localhost:3000/',
  'http://localhost:3000/index.html',
  'http://localhost:3000/index.html?from=test',
]) {
  await page.goto(start, { waitUntil: 'load' })
  console.log(start, '->', page.url().replace('http://localhost:3000', ''))
  console.log('heading:', (await page.locator('h1').first().innerText()).replace(/\s+/g, ' ').trim())
}

await browser.close()
