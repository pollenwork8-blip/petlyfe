import { chromium } from 'playwright-core'
const exe = '/workspace/homes/819b6fb42ff5e7457369ad80/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell'
const browser = await chromium.launch({ executablePath: exe })
const page = await browser.newPage({ viewport: { width: 1080, height: 1350 } })
let bad = 0
for (const spec of process.argv.slice(2)) {
  await page.goto(`http://localhost:3000/s/87dc6e6e970f3a14/posts/${spec}.html`)
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(250)
  const info = await page.evaluate(() => {
    const card = document.querySelector('.post').getBoundingClientRect()
    const body = document.querySelector('.body')?.getBoundingClientRect()
    const foot = document.querySelector('.foot')?.getBoundingClientRect()
    const lines = document.querySelectorAll('.body .ln').length
    return {
      lines,
      bodyBottom: Math.round(body.bottom - card.top),
      footBottom: Math.round(foot.bottom - card.top),
      footTop: Math.round(foot.top - card.top),
      overflow: Math.round(card.scrollHeight),
    }
  })
  const flag = info.footBottom > 1340 || info.overflow > 1350 ? ' OVER' : ''
  if (flag) bad++
  console.log(spec.padEnd(16), 'lines', info.lines, 'body->', info.bodyBottom, 'foot', info.footTop + '-' + info.footBottom, flag)
}
console.log('cards over the edge:', bad)
await browser.close()
