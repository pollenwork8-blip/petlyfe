import { chromium } from 'playwright-core'

const url = process.argv[2] || 'http://127.0.0.1:3000/launch.html'
const out = process.argv[3] || 'tmp/launch-shot.png'
const w = Number(process.argv[4] || 390)
const h = Number(process.argv[5] || 844)

const browser = await chromium.launch({
  executablePath: '/workspace/homes/819b6fb42ff5e7457369ad80/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell',
  args: ['--no-sandbox', '--font-render-hinting=none']
})
const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2 })
await page.goto(url, { waitUntil: 'networkidle' })
await page.waitForTimeout(1200)
const box = await page.evaluate(() => {
  const r = (sel) => { const el = document.querySelector(sel); if (!el) return null; const b = el.getBoundingClientRect(); return { top: Math.round(b.top), bottom: Math.round(b.bottom), left: Math.round(b.left), height: Math.round(b.height) } }
  return { h1: r('h1'), lede: r('.lede'), form: r('form'), offer: r('.offer-line'), button: r('button'), note: r('.note'), footer: r('footer'), vh: innerHeight, scroll: document.documentElement.scrollHeight }
})
console.log(JSON.stringify(box, null, 1))
await page.screenshot({ path: out })
await browser.close()
