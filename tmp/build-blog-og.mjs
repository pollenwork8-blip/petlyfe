// Renders the 1200x630 share images for the blog, About and the poster tool.
import { chromium } from 'playwright-core'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { SITE } from './blog-lib.mjs'
import dogLicence from './blog-content/dog-licence.mjs'
import deworming from './blog-content/deworming.mjs'
import movingHouse from './blog-content/moving-house.mjs'
import petDies from './blog-content/pet-dies.mjs'
import newPuppy from './blog-content/new-puppy.mjs'

const ROOT = '/workspace/chats/819b6fb42ff5e7457369ad80'
const OUT = `${ROOT}/public/blog/og`
mkdirSync(OUT, { recursive: true })

const logo = readFileSync(`${ROOT}/public/brand/petlyfe-dark.svg`).toString('base64')

const items = [
  { name: 'blog', kicker: 'The PetLyfe blog', title: 'Pet care guides for South African pet owners.', foot: 'petlyfe.co.za/blog' },
  { name: 'pet-vaccination-schedule-south-africa', kicker: 'Vaccinations', title: 'Pet vaccination schedule in South Africa: what to keep on file', foot: 'petlyfe.co.za/blog' },
  { name: 'lost-pet-south-africa-first-24-hours', kicker: 'Lost pets', title: 'Lost pet in South Africa: what to do in the first 24 hours', foot: 'petlyfe.co.za/blog' },
  { name: 'pet-microchip-south-africa', kicker: 'Microchips', title: 'Pet microchip in South Africa: how it works, and what to check today', foot: 'petlyfe.co.za/blog' },
  ... [newPuppy, deworming, dogLicence, movingHouse, petDies].map((p) => ({
    name: p.slug,
    kicker: p.kicker,
    title: p.h1,
    foot: 'petlyfe.co.za/blog',
  })),
  { name: 'lost-pet-poster-tool', kicker: 'Free tool', title: 'Lost pet poster maker', foot: 'petlyfe.co.za/tools/lost-pet-poster' },
  { name: 'about', kicker: 'About PetLyfe', title: 'Pet care records for South African pet owners.', foot: 'petlyfe.co.za/about' },
]

const fontFor = (t) => (t.length > 64 ? 58 : t.length > 50 ? 64 : t.length > 34 ? 72 : 84)

const html = (it) => `<!DOCTYPE html><html><head><meta charset="utf-8">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,400..800&family=Manrope:wght@500;700;800&display=swap">
<style>
  * { box-sizing: border-box; margin: 0 }
  html, body { width: 1200px; height: 630px }
  body {
    position: relative; overflow: hidden; color: #fff;
    font-family: "Manrope", system-ui, sans-serif;
    background:
      radial-gradient(720px 520px at 88% 10%, rgba(200, 243, 154, .26), transparent 64%),
      radial-gradient(620px 460px at 2% 98%, rgba(169, 98, 26, .34), transparent 62%),
      linear-gradient(135deg, #081F15 0%, #0E4430 48%, #145C42 100%);
    display: flex; flex-direction: column; justify-content: space-between; padding: 60px 76px 54px;
  }
  .ring { position: absolute; right: -110px; bottom: -150px; width: 420px; height: 420px; border-radius: 50%; border: 44px solid rgba(200, 243, 154, .14) }
  .ring.two { right: 190px; bottom: -260px; width: 320px; height: 320px; border-width: 30px; border-color: rgba(255, 255, 255, .07) }
  .logo { height: 44px; width: auto; align-self: flex-start; position: relative }
  .mid { position: relative; max-width: 1040px }
  .kicker { display: inline-flex; align-items: center; gap: 11px; font-size: 19px; font-weight: 800; letter-spacing: .15em; text-transform: uppercase; color: #C8F39A }
  .kicker::before { content: ""; width: 11px; height: 11px; border-radius: 50%; background: #C8F39A; box-shadow: 0 0 0 6px rgba(200, 243, 154, .24) }
  h1 { margin-top: 22px; font-family: "Bricolage Grotesque", "Manrope", sans-serif; font-weight: 800; letter-spacing: -.03em; line-height: 1.04; text-wrap: balance }
  .bot { position: relative; display: flex; justify-content: space-between; align-items: center; font-size: 22px; font-weight: 700; color: rgba(255, 255, 255, .82) }
  .bot b { font-weight: 800; color: #fff }
</style></head><body>
  <div class="ring"></div><div class="ring two"></div>
  <img class="logo" src="data:image/svg+xml;base64,${logo}" alt="">
  <div class="mid">
    <span class="kicker">${it.kicker}</span>
    <h1 style="font-size:${fontFor(it.title)}px">${it.title}</h1>
  </div>
  <div class="bot"><b>PetLyfe</b><span>${it.foot}</span></div>
</body></html>`

const EXE =
  '/workspace/homes/819b6fb42ff5e7457369ad80/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell'
const browser = await chromium.launch({ executablePath: EXE })
const context = await browser.newContext({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 })
const page = await context.newPage()

for (const it of items) {
  await page.setContent(html(it), { waitUntil: 'networkidle' })
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(150)
  const buf = await page.screenshot({ type: 'jpeg', quality: 87, clip: { x: 0, y: 0, width: 1200, height: 630 } })
  writeFileSync(`${OUT}/${it.name}.jpg`, buf)
  const h = await page.evaluate(() => Math.round(document.querySelector('h1').getBoundingClientRect().height))
  console.log(it.name, Math.round(buf.length / 1024) + 'KB', 'title h', h)
}
await browser.close()
