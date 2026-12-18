import { chromium } from 'playwright-core'
const exe = '/workspace/homes/819b6fb42ff5e7457369ad80/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell'
const token = '87dc6e6e970f3a14'
const browser = await chromium.launch({ executablePath: exe })
const page = await browser.newPage({ viewport: { width: 1080, height: 1350 } })
for (const spec of process.argv.slice(2)) {
  const [dir, name] = spec.split('/')
  await page.goto(`http://localhost:3000/s/${token}/${dir}/${name}.html`)
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(400)
  const info = await page.evaluate(() => {
    const card = document.querySelector('.post, .slide')
    const cardRect = card.getBoundingClientRect()
    const out = []
    card.querySelectorAll('img').forEach((img) => {
      const r = img.getBoundingClientRect()
      const host = img.closest('.phone, .media, .shot')
      const h = host ? host.getBoundingClientRect() : r
      out.push({
        src: img.getAttribute('src'),
        host: host ? host.className : 'img',
        top: Math.round(h.top - cardRect.top),
        bottom: Math.round(h.bottom - cardRect.top),
        left: Math.round(h.left - cardRect.left),
        right: Math.round(h.right - cardRect.left),
        card: [Math.round(cardRect.width), Math.round(cardRect.height)],
      })
    })
    return out.filter((i) => i.src.includes('screens/'))
  })
  for (const i of info) {
    const over = []
    if (i.bottom > i.card[1]) over.push(`below card by ${i.bottom - i.card[1]}`)
    if (i.top < 0) over.push(`above card by ${-i.top}`)
    if (i.right > i.card[0]) over.push(`past right by ${i.right - i.card[0]}`)
    console.log(`${dir}/${name} ${i.host} box ${i.left},${i.top} ${i.right - i.left}x${i.bottom - i.top}${over.length ? ' :: ' + over.join(', ') : ''}`)
  }
}
await browser.close()
