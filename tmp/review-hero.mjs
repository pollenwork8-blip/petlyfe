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
    const screen = document.querySelector('.hero-screen').getBoundingClientRect()
    const track = getComputedStyle(document.querySelector('.hero-track')).transform
    const m = track === 'none' ? [1, 0, 0, 1, 0, 0] : track.match(/-?[\d.]+/g).map(Number)
    const tabs = [...document.querySelectorAll('.hero-tab')].map((el) => {
      const cs = getComputedStyle(el)
      return {
        label: el.querySelector('b').textContent,
        bg: cs.backgroundColor,
        color: cs.color,
        tf: cs.transform,
      }
    })
    return {
      pageIndex: +(-m[4] / screen.width).toFixed(2),
      activeTabs: tabs.filter((x) => x.bg !== 'rgba(0, 0, 0, 0)' && x.bg !== 'rgba(0, 0, 0, 0.8)').map((x) => x.label),
      pressedTabs: tabs.filter((x) => x.tf !== 'none' && x.tf !== 'matrix(1, 0, 0, 1, 0, 0)').map((x) => x.label),
    }
  })
}

// desktop light
{
  const { context, page, errors } = await open({ viewport: { width: 1440, height: 900 } })
  console.log('desktop overflow', await page.evaluate(() => document.documentElement.scrollWidth - innerWidth))
  console.log('layout', JSON.stringify(await page.evaluate(() => {
    const r = (s) => { const b = document.querySelector(s).getBoundingClientRect(); return [Math.round(b.x), Math.round(b.y), Math.round(b.width), Math.round(b.height)] }
    return {
      phone: r('.hero-phone'), screen: r('.hero-screen'), tabbar: r('.hero-tabbar'),
      tabs: [...document.querySelectorAll('.hero-tab')].map((el) => { const b = el.getBoundingClientRect(); return [Math.round(b.x), Math.round(b.y), Math.round(b.width), Math.round(b.height)] }),
    }
  })))
  for (const t of [0, 500, 2400, 2450, 2700, 3000, 6400, 11500, 15500, 18400, 19000, 19999]) {
    console.log('t=' + t, JSON.stringify(await at(page, t)))
  }
  for (const [t, name] of [[500, 'act-hold'], [2500, 'pet-press'], [6700, 'shop-press']]) {
    await at(page, t)
    await page.locator('.hero-stage').screenshot({ path: `tmp/rv-${name}.png` })
  }
  await page.locator('#product').scrollIntoViewIfNeeded()
  await at(page, 500)
  await page.locator('#product').screenshot({ path: 'tmp/rv-product.png' })
  console.log('errors', errors)
  await context.close()
}

// desktop dark
{
  const { context, page } = await open({ viewport: { width: 1440, height: 900 }, colorScheme: 'dark' })
  await at(page, 6700)
  await page.locator('.hero-stage').screenshot({ path: 'tmp/rv-dark.png' })
  await page.locator('#product').scrollIntoViewIfNeeded()
  await page.locator('#product').screenshot({ path: 'tmp/rv-product-dark.png' })
  console.log('dark', JSON.stringify(await at(page, 6700)))
  await context.close()
}

// mobile
{
  const { context, page } = await open({ viewport: { width: 390, height: 844 } })
  console.log('mobile', JSON.stringify(await page.evaluate(() => {
    const b = document.querySelector('.hero-phone').getBoundingClientRect()
    return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height), overflow: document.documentElement.scrollWidth - innerWidth }
  })))
  await at(page, 2500)
  await page.locator('.hero-stage').screenshot({ path: 'tmp/rv-mobile.png' })
  await page.locator('#product').scrollIntoViewIfNeeded()
  await at(page, 500)
  await page.locator('#product').screenshot({ path: 'tmp/rv-product-m.png' })
  await context.close()
}

// reduced motion
{
  const { context, page } = await open({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })
  console.log('reduced', JSON.stringify(await page.evaluate(() => ({
    active: [...document.querySelectorAll('.hero-tab')].filter((el) => getComputedStyle(el).backgroundColor !== 'rgba(0, 0, 0, 0)').map((el) => el.querySelector('b').textContent),
    track: getComputedStyle(document.querySelector('.hero-track')).transform,
    tabsAnim: [...document.querySelectorAll('.hero-tab')].map((el) => getComputedStyle(el).animationName),
    phoneAnim: getComputedStyle(document.querySelector('.hero-phone')).animationName,
  }))))
  await page.locator('.hero-stage').screenshot({ path: 'tmp/rv-reduced.png' })
  await context.close()
}

await browser.close()
