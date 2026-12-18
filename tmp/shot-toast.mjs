import { chromium } from 'playwright-core'

const browser = await chromium.launch({
  executablePath: '/workspace/homes/819b6fb42ff5e7457369ad80/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--force-color-profile=srgb']
})

function box(r) { return r ? { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) } : null }

for (const [w, h, name] of [[390, 844, 'toast-844'], [384, 734, 'toast-734'], [1280, 800, 'toast-desktop']]) {
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2 })
  // Mock the API: no row goes into the real waitlist.
  await page.route('**/api/launch-waitlist', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true }) })
  )
  await page.goto('http://localhost:3000/launch.html', { waitUntil: 'networkidle' })
  const before = await page.evaluate(() => {
    const h1 = document.querySelector('h1').getBoundingClientRect()
    return { h1Top: Math.round(h1.top), h1Bottom: Math.round(h1.bottom) }
  })
  await page.fill('#email', 'check@example.com')
  await page.fill('#phone', '+27 82 000 0000')
  await page.click('button[type=submit]')
  await page.waitForSelector('body.sent')
  await page.waitForTimeout(900)
  const after = await page.evaluate(() => {
    const t = document.getElementById('toast')
    const cs = getComputedStyle(t)
    const h1 = document.querySelector('h1').getBoundingClientRect()
    return {
      opacity: cs.opacity, visibility: cs.visibility, box: t.getBoundingClientRect().toJSON(),
      h1Top: Math.round(h1.top), h1Bottom: Math.round(h1.bottom),
      formVisible: getComputedStyle(document.getElementById('join')).visibility,
      docH: document.documentElement.scrollHeight
    }
  })
  console.log(name, JSON.stringify({ before, ...after, box: box(after.box) }))
  await page.screenshot({ path: `tmp/${name}.png` })
  await page.close()
}

await browser.close()
