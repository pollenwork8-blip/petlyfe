import { chromium } from 'playwright-core'

const EXE =
  '/workspace/homes/819b6fb42ff5e7457369ad80/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell'

const browser = await chromium.launch({ executablePath: EXE })
for (const [name, width, height] of [
  ['d1440', 1440, 900],
  ['d1100', 1100, 800],
  ['d961', 961, 800],
  ['t768', 768, 1024],
  ['m390', 390, 844],
  ['s320', 320, 700],
]) {
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: 1,
    reducedMotion: 'reduce',
    locale: 'en-ZA',
  })
  await context.addInitScript(() => {
    try { localStorage.setItem('petlyfe.cookie-consent', new Date().toISOString()) } catch {}
  })
  const page = await context.newPage()
  await page.goto('http://localhost:3000/', { waitUntil: 'networkidle' })
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(300)
  const info = await page.evaluate(() => {
    const r = s => { const e = document.querySelector(s); if (!e || getComputedStyle(e).display === 'none') return null; const b = e.getBoundingClientRect(); return { t: Math.round(b.top), b: Math.round(b.bottom), l: Math.round(b.left), r: Math.round(b.right), w: Math.round(b.width), h: Math.round(b.height) } }
    const card = r('.hero-media-card'), phone = r('.hero-phone'), a = r('.hero-float-a'), bb = r('.hero-float-b')
    const hero = r('.hero')
    return {
      heroH: hero.h, card, phone, a, bb,
      phoneAboveCard: card && phone ? card.t - phone.t : null,
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    }
  })
  console.log(name, JSON.stringify(info))
  await page.locator('.hero').screenshot({ path: `tmp/hero-${name}.png` })
  await context.close()
}
await browser.close()
