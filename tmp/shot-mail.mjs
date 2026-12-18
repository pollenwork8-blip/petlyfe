import fs from 'node:fs'
import { chromium } from 'playwright-core'

const src = fs.readFileSync('api/enquiries.ts', 'utf8')
const start = src.indexOf('function launchMailHtml(): string {')
const open = src.indexOf('`', start)
const close = src.indexOf('`\n}', open)
if (start < 0 || open < 0 || close < 0) throw new Error('html not found')
let html = src.slice(open + 1, close)
html = html
  .replace(/\$\{SANS\}/g, "'Manrope',-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif")
  .replace(/\$\{HEAD\}/g, "'Bricolage Grotesque','Manrope',-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif")
  .replace(/\$\{LAUNCH_URL\}/g, 'https://www.petlyfe.co.za/launch')
if (html.includes('${')) throw new Error('leftover interpolation: ' + html.match(/\$\{[^}]*\}/)[0])
fs.writeFileSync('tmp/launch-mail.html', html)
console.log('bytes', html.length, 'leftover', (html.match(/\$\{/g) || []).length)

const browser = await chromium.launch({
  executablePath: '/workspace/homes/819b6fb42ff5e7457369ad80/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--force-color-profile=srgb']
})
for (const [w, h, name] of [[390, 1100, 'mail-390'], [700, 1000, 'mail-700']]) {
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2 })
  await page.goto('file:///workspace/chats/819b6fb42ff5e7457369ad80/tmp/launch-mail.html', { waitUntil: 'load' })
  await page.waitForTimeout(1200)
  console.log(name, JSON.stringify(await page.evaluate(() => ({
    docW: document.documentElement.scrollWidth,
    docH: document.documentElement.scrollHeight
  }))))
  await page.screenshot({ path: `tmp/${name}.png`, fullPage: true })
  await page.close()
}
await browser.close()
