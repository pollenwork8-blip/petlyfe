import { chromium } from 'playwright-core'
import { readFileSync, globSync } from 'node:fs'

const EXE =
  '/workspace/homes/819b6fb42ff5e7457369ad80/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell'
const BASE = 'http://localhost:3000'
const browser = await chromium.launch({ executablePath: EXE })

async function open(url, opts = {}) {
  const context = await browser.newContext({ locale: 'en-ZA', ...opts })
  await context.addInitScript(() => {
    try { localStorage.setItem('petlyfe.cookie-consent', new Date().toISOString()) } catch {}
  })
  const page = await context.newPage()
  const errors = [], failed = []
  page.on('pageerror', (e) => errors.push(String(e)))
  page.on('response', (r) => { if (r.status() >= 400) failed.push(r.status() + ' ' + r.url()) })
  await page.goto(url, { waitUntil: 'networkidle' })
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(250)
  return { context, page, errors, failed }
}

// 1. every blog/about/tool page: render, title, overflow, errors, screenshots for a few
const pages = [
  ['/blog', 1440, 900, 'light', 'bi-d2', true],
  ['/blog', 390, 844, 'light', 'bi-m2', false],
  ['/about', 1440, 900, 'light', 'about-d', true],
  ['/about', 390, 844, 'dark', 'about-m', false],
  ['/tools/lost-pet-poster', 1440, 900, 'light', 'tool-d', true],
  ['/tools/lost-pet-poster', 390, 844, 'light', 'tool-m', true],
  ['/blog/new-puppy-checklist-south-africa', 1440, 900, 'light', 'pup-d', false],
  ['/blog/deworming-flea-tick-schedule-south-africa', 1440, 900, 'light', 'dew-d', false],
  ['/blog/dog-licence-south-africa', 1440, 900, 'light', 'dog-d', false],
  ['/blog/moving-house-with-pets-south-africa', 390, 844, 'light', 'mov-m', true],
  ['/blog/when-your-pet-dies-south-africa', 390, 844, 'dark', 'dies-m', false],
]
for (const [path, w, h, scheme, tag, shot] of pages) {
  const { context, page, errors, failed } = await open(BASE + path, { viewport: { width: w, height: h }, colorScheme: scheme, deviceScaleFactor: 1 })
  const info = await page.evaluate(() => ({
    title: document.title,
    overflow: document.documentElement.scrollWidth - innerWidth,
    h1: document.querySelector('h1')?.textContent.trim(),
    isHome: !!document.querySelector('.hero-media, #siteMega'),
  }))
  console.log(tag, JSON.stringify(info), 'errors', JSON.stringify(errors), 'failed', JSON.stringify(failed))
  if (shot) await page.screenshot({ path: `tmp/${tag}.png`, fullPage: true })
  await context.close()
}

// 2. poster tool behaviour: fill the form, add a photo, check the preview, print view
{
  const { context, page, errors } = await open(BASE + '/tools/lost-pet-poster', { viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 })
  await page.fill('#name', 'Bella')
  await page.selectOption('#kind', 'Dog')
  await page.fill('#looks', 'Small brown lab cross, red collar')
  await page.fill('#seen', 'Near 7th Street, Linden, Johannesburg')
  await page.fill('#date', '2026-12-16')
  await page.fill('#phone', '082 123 4567')
  await page.fill('#note', 'Nervous. Please do not chase.')
  await page.setInputFiles('#photo', 'public/home/hero-poster.webp')
  await page.waitForTimeout(500)
  const preview = await page.evaluate(() => ({
    kind: document.getElementById('posterKind').textContent,
    name: document.getElementById('posterName').textContent,
    seen: document.getElementById('posterSeen').textContent,
    phone: document.getElementById('posterPhone').textContent,
    hasImg: !!document.querySelector('#posterPhoto img'),
    posterW: Math.round(document.getElementById('poster').getBoundingClientRect().width),
    posterH: Math.round(document.getElementById('poster').getBoundingClientRect().height),
  }))
  console.log('poster preview', JSON.stringify(preview), 'errors', JSON.stringify(errors))
  await page.locator('.tool-grid').screenshot({ path: 'tmp/tool-filled.png' })
  await page.emulateMedia({ media: 'print' })
  await page.waitForTimeout(200)
  const printInfo = await page.evaluate(() => {
    const vis = (sel) => { const el = document.querySelector(sel); if (!el) return 'missing'; const s = getComputedStyle(el); return s.display !== 'none' && el.getBoundingClientRect().height > 0 ? 'visible' : 'hidden' }
    return { top: vis('.top'), form: vis('.tool-form'), poster: vis('.poster'), footer: vis('.page-foot'), posterH: Math.round(document.getElementById('poster').getBoundingClientRect().height) }
  })
  console.log('print view', JSON.stringify(printInfo))
  await page.screenshot({ path: 'tmp/tool-print.png', fullPage: true })
  await context.close()
}

// 3. homepage + tracker heights, nav fit, FAQ
for (const [w, h] of [[1440, 900], [390, 844], [375, 812]]) {
  const { context, page, errors } = await open(BASE + '/', { viewport: { width: w, height: h }, deviceScaleFactor: 1 })
  const info = await page.evaluate(() => {
    const rows = [...document.querySelectorAll('main > section, footer')].map((el) => (el.tagName === 'FOOTER' ? 'foot' : (el.id || 'section')) + ':' + +(el.getBoundingClientRect().height / innerHeight).toFixed(2))
    const nl = document.querySelector('.nav-links').getBoundingClientRect(), wr = document.querySelector('.nav .wrap').getBoundingClientRect()
    return { rows, navFits: nl.right <= wr.right + 1, overflow: document.documentElement.scrollWidth - innerWidth }
  })
  console.log('home ' + w + 'x' + h, JSON.stringify(info), 'errors', JSON.stringify(errors))
  await context.close()
}
{
  const { context, page, errors } = await open(BASE + '/tracker', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 })
  const info = await page.evaluate(() => {
    const rows = [...document.querySelectorAll('main > section')].map((el) => (el.id || 'section') + ':' + +(el.getBoundingClientRect().height / innerHeight).toFixed(2))
    return { rows, overflow: document.documentElement.scrollWidth - innerWidth }
  })
  console.log('tracker 390x844', JSON.stringify(info), 'errors', JSON.stringify(errors))
  await context.close()
}
await browser.close()
