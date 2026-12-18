import { chromium } from 'playwright-core'

const EXE =
  '/workspace/homes/819b6fb42ff5e7457369ad80/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell'
const browser = await chromium.launch({ executablePath: EXE })

async function open(opts) {
  const context = await browser.newContext({ locale: 'en-ZA', ...opts })
  await context.addInitScript(() => {
    try { localStorage.setItem('petlyfe.cookie-consent', new Date().toISOString()) } catch {}
  })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.goto('http://localhost:3000/', { waitUntil: 'networkidle' })
  await page.evaluate(() => document.fonts.ready)
  return { context, page, errors }
}

async function at(page, t) {
  await page.evaluate((ms) => {
    document.getAnimations().forEach((a) => {
      if (!(a instanceof CSSAnimation)) return
      if (!a.animationName.startsWith('hero-')) return
      a.pause()
      a.currentTime = ms
    })
  }, t)
  await page.waitForTimeout(60)
  return page.evaluate(() => {
    const track = document.querySelector('.hero-track').getBoundingClientRect()
    const screen = document.querySelector('.hero-screen').getBoundingClientRect()
    const tabs = [...document.querySelectorAll('.hero-tab-in')].map((el) => {
      const cs = getComputedStyle(el)
      return {
        label: el.querySelector('b').textContent,
        bg: cs.backgroundColor,
        color: cs.color,
        tf: cs.transform,
      }
    })
    return {
      pageIndex: +((-track.x + screen.x) / screen.width).toFixed(2),
      activeTabs: tabs.filter((x) => x.bg !== 'rgba(0, 0, 0, 0)').map((x) => x.label),
      pressedTabs: tabs.filter((x) => x.tf !== 'none' && x.tf !== 'matrix(1, 0, 0, 1, 0, 0)').map((x) => x.label),
    }
  })
}

// desktop light
{
  const { context, page, errors } = await open({ viewport: { width: 1440, height: 900 } })
  console.log('desktop overflow', await page.evaluate(() => document.documentElement.scrollWidth - innerWidth))
  for (const t of [500, 2700, 3500, 6700, 11500, 15500, 18700]) {
    console.log('t=' + t, JSON.stringify(await at(page, t)))
  }
  for (const [t, name] of [[500, 'act-hold'], [2700, 'pet-press'], [3500, 'pet-hold']]) {
    await at(page, t)
    await page.locator('.hero-stage').screenshot({ path: `tmp/tabs-${name}.png` })
  }
  console.log('errors', errors)
  await context.close()
}

// desktop dark
{
  const { context, page } = await open({ viewport: { width: 1440, height: 900 }, colorScheme: 'dark' })
  await at(page, 3500)
  await page.locator('.hero-stage').screenshot({ path: 'tmp/tabs-dark.png' })
  await context.close()
}

// mobile
{
  const { context, page } = await open({ viewport: { width: 390, height: 844 } })
  const box = await page.evaluate(() => {
    const r = document.querySelector('.hero-phone').getBoundingClientRect()
    return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), overflow: document.documentElement.scrollWidth - innerWidth }
  })
  console.log('mobile', JSON.stringify(box))
  await at(page, 2700)
  await page.locator('.hero-stage').screenshot({ path: 'tmp/tabs-mobile.png' })
  await context.close()
}

// reduced motion
{
  const { context, page } = await open({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })
  console.log('reduced', JSON.stringify(await page.evaluate(() => ({
    active: [...document.querySelectorAll('.hero-tab-in')].filter((el) => getComputedStyle(el).backgroundColor !== 'rgba(0, 0, 0, 0)').map((el) => el.querySelector('b').textContent),
    x: getComputedStyle(document.querySelector('.hero-track')).transform,
  }))))
  await page.locator('.hero-stage').screenshot({ path: 'tmp/tabs-reduced.png' })
  await context.close()
}

await browser.close()
