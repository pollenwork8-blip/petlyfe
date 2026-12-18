import { chromium } from 'playwright-core'
const exe = '/workspace/homes/819b6fb42ff5e7457369ad80/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell'
const browser = await chromium.launch({ executablePath: exe })

for (const [w, h] of [[390, 844], [384, 734], [1280, 800]]) {
  const context = await browser.newContext({ viewport: { width: w, height: h } })
  const page = await context.newPage()
  const errors = []
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.route('**/api/push-key', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ key: 'B'.repeat(87) }) }))
  await page.route('**/api/launch-alerts', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }))
  await page.goto('http://localhost:3000/launch.html')
  await page.waitForTimeout(900)

  const box = await page.evaluate(() => {
    const r = (sel) => { const e = document.querySelector(sel); if (!e) return null; const b = e.getBoundingClientRect(); return [Math.round(b.top), Math.round(b.bottom), Math.round(b.width)] }
    return { h1: r('h1'), form: r('form'), ways: r('.ways'), install: r('#install'), alerts: r('#alerts'), manifest: !!document.querySelector('link[rel=manifest]') }
  })
  console.log(w + 'x' + h, JSON.stringify(box))

  await page.click('#install')
  console.log(' install ->', JSON.stringify(await page.textContent('#way-msg')))

  await page.click('#alerts')
  console.log(' alerts no email ->', JSON.stringify(await page.textContent('#way-msg')))

  await page.fill('#email', 'test@example.com')
  await page.click('#alerts')
  await page.waitForTimeout(700)
  console.log(' alerts with email ->', JSON.stringify(await page.textContent('#way-msg')))

  console.log(' errors:', JSON.stringify(errors))
  await page.screenshot({ path: `tmp/ways-${w}.png` })
  await context.close()
}
await browser.close()
