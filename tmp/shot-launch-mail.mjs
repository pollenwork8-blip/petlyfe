import { chromium } from 'playwright-core'
const exe = '/workspace/homes/819b6fb42ff5e7457369ad80/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell'
const browser = await chromium.launch({ executablePath: exe })
for (const [w, name] of [[390, 'launch-mail-390'], [700, 'launch-mail-700']]) {
  const page = await browser.newPage({ viewport: { width: w, height: 1200 } })
  await page.goto('file:///workspace/chats/819b6fb42ff5e7457369ad80/emails/resend/launch-waitlist.html')
  await page.waitForTimeout(600)
  const height = await page.evaluate(() => document.body.scrollHeight)
  await page.screenshot({ path: `tmp/${name}.png`, fullPage: true })
  console.log(name, w, height)
  await page.close()
}
await browser.close()
