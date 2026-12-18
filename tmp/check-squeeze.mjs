import { chromium } from 'playwright-core'
const exe = '/workspace/homes/819b6fb42ff5e7457369ad80/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell'
const token = '87dc6e6e970f3a14'
const browser = await chromium.launch({ executablePath: exe })
const page = await browser.newPage({ viewport: { width: 1080, height: 1350 } })
const dirs = ['posts', 'carousels']
for (const dir of dirs) {
  const list = await page.evaluate(async (d) => {
    const r = await fetch(`http://localhost:3000/s/${'87dc6e6e970f3a14'}/${d}/index.json`).catch(() => null)
    return r ? await r.json() : null
  }, dir).catch(() => null)
}
const names = process.argv.slice(2)
for (const spec of names) {
  const [dir, name] = spec.split('/')
  await page.goto(`http://localhost:3000/s/${token}/${dir}/${name}.html`)
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(400)
  const bad = await page.evaluate(() =>
    Array.from(document.images).map((img) => {
      const r = img.getBoundingClientRect()
      return {
        src: img.getAttribute('src'),
        shown: [+r.width.toFixed(1), +r.height.toFixed(1)],
        natural: [img.naturalWidth, img.naturalHeight],
        ratioShown: +(r.width / r.height).toFixed(4),
        ratioNatural: +(img.naturalWidth / img.naturalHeight).toFixed(4),
      }
    }).filter((i) => i.src.includes('screens/')),
  )
  for (const i of bad) {
    const off = +(i.ratioShown / i.ratioNatural).toFixed(3)
    console.log(`${dir}/${name} ${i.src} shown ${i.shown} natural ${i.natural} ratio ${off}`)
  }
}
await browser.close()
