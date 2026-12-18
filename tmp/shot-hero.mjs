import { chromium } from 'playwright-core'

const EXE =
  '/workspace/homes/819b6fb42ff5e7457369ad80/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell'

const browser = await chromium.launch({ executablePath: EXE })
for (const [name, width, height, dark] of [
  ['desktop-light', 1440, 900, false],
  ['desktop-dark', 1440, 900, true],
  ['mobile-light', 390, 844, false],
  ['mobile-dark', 390, 844, true],
  ['small-light', 320, 700, false],
  ['tablet-light', 768, 1024, false],
]) {
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: 1,
    colorScheme: dark ? 'dark' : 'light',
    reducedMotion: 'reduce',
    locale: 'en-ZA',
  })
  await context.addInitScript(() => {
    try {
      localStorage.setItem('petlyfe.cookie-consent', new Date().toISOString())
    } catch {}
  })
  const page = await context.newPage()
  await page.goto('http://localhost:3000/', { waitUntil: 'networkidle' })
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(500)
  await page.locator('.hero').screenshot({ path: `tmp/hero-${name}.png` })
  const info = await page.evaluate(() => {
    const icon = document.querySelector('.hero-float-icon')
    const cs = getComputedStyle(icon)
    const h1 = document.querySelector('.hero-copy h1')
    const lines = []
    const walker = document.createTreeWalker(h1, NodeFilter.SHOW_TEXT)
    const map = new Map()
    let node
    while ((node = walker.nextNode())) {
      for (let i = 0; i < node.textContent.length; i++) {
        const r = document.createRange()
        r.setStart(node, i)
        r.setEnd(node, i + 1)
        const rect = r.getBoundingClientRect()
        if (rect.width > 0) {
          const top = Math.round(rect.top)
          map.set(top, (map.get(top) || '') + node.textContent[i])
        }
      }
    }
    for (const [, text] of [...map.entries()].sort((a, b) => a[0] - b[0])) lines.push(text.trim())
    return {
      icon: { display: cs.display, color: cs.color, place: cs.placeItems, marginTop: cs.marginTop },
      h1: lines,
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    }
  })
  console.log(name, JSON.stringify(info))
  await context.close()
}
await browser.close()
