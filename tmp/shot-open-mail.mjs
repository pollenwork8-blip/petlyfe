import { chromium } from 'playwright-core'
const exe = '/workspace/homes/819b6fb42ff5e7457369ad80/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell'
const browser = await chromium.launch({ executablePath: exe })
const page = await browser.newPage({ viewport: { width: 390, height: 1000 } })
await page.goto('file:///workspace/chats/819b6fb42ff5e7457369ad80/emails/resend/launch-open.html')
await page.waitForTimeout(600)
await page.screenshot({ path: 'tmp/launch-open-390.png', fullPage: true })
console.log('rendered')
await browser.close()
