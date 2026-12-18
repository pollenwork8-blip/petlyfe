// Build the launch posters: 1080 × 1350 pages, then 1080 × 1350 high-quality JPGs for the feed.
// Poster 1 is the mark alone. Posters 2 and 3 use the same real photos and the
// same type as the social set, so the launch reads as PetLyfe, not as a poster.
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import sharp from 'sharp'
import path from 'node:path'

const CREAM = '#FBF4E4'
const FOREST = '#145C42'
const LIME = '#C8F39A'
const ORANGE = '#F28A3C'
const INK = '#292D29'
const MUTED = '#5F665D'

const HEAD =
  "'Bricolage Grotesque','Manrope',system-ui,-apple-system,'Segoe UI',Roboto,sans-serif"
const BODY = "'Manrope',system-ui,-apple-system,'Segoe UI',Roboto,sans-serif"
const FONTS =
  'https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,400..800&family=Manrope:wght@400;500;600;700;800&display=swap'

const light = await readFile('public/brand/petlyfe-light.svg', 'utf8')
const dark = await readFile('public/brand/petlyfe-dark.svg', 'utf8')

/** The lockup as an inline SVG, in the colour the poster needs. */
const logo = (height, svg) => {
  const width = Math.round((height * 1000) / 182.5)
  return svg.replace(
    /<svg[^>]*>/,
    `<svg class="logo" width="${width}" height="${height}" viewBox="0 0 1000 182.5" role="img" aria-label="PetLyfe">`,
  )
}

const frame = (title, css, content) => `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${title}</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="${FONTS}">
<style>
  *{box-sizing:border-box}
  html,body{margin:0;padding:0}
  .poster{
    position:relative; width:1080px; height:1350px; overflow:hidden;
    font-family:${BODY}; color:${INK};
  }
  .logo{display:block}
  .stripe{position:absolute;left:0;right:0;top:0;height:10px;display:flex;z-index:3}
  .stripe span{flex:1}
  /* A photo block that fades into the panel under it, as the social cards do. */
  /* Round photo window: a soft arch like the PetLyfe mark. */
  .shot{position:relative;flex:none;border-radius:440px 440px 40px 40px;overflow:hidden;
    box-shadow:0 1px 2px rgba(20,30,20,.05),0 18px 34px -26px rgba(20,30,20,.45),0 4px 10px -8px rgba(20,30,20,.12)}
  .shot img{width:100%;height:100%;object-fit:cover;display:block}
  .shot::after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,0) 72%,var(--fade) 100%)}
  .poster > *:not(.blobs):not(.stripe):not(.stamp){position:relative;z-index:1}
  .blobs{position:absolute;inset:0;z-index:0;overflow:hidden;pointer-events:none}
  .blob{position:absolute;border-radius:50%;filter:blur(72px)}
  .blob.a{width:540px;height:540px;left:-180px;bottom:-170px}
  .blob.b{width:470px;height:470px;right:-160px;top:-140px}
  .blob.c{width:330px;height:330px;right:-120px;bottom:90px}
  .stamp{position:absolute;z-index:4;width:168px;height:168px;border-radius:50%;
    display:flex;align-items:center;justify-content:center;text-align:center;padding:24px;
    transform:rotate(-8deg);font-family:${BODY};font-size:16px;font-weight:800;line-height:1.2;
    letter-spacing:.12em;text-transform:uppercase;color:${FOREST};background:rgba(247,247,242,.94);
    box-shadow:0 14px 30px -18px rgba(20,30,20,.45)}
  .stamp::after{content:"";position:absolute;inset:10px;border-radius:50%;border:1.5px dashed currentColor;opacity:.42}
  .stamp span{display:block;max-width:108px;text-wrap:balance}
  .eyebrow{display:flex;align-items:center;gap:14px;font-size:21px;font-weight:800;
    letter-spacing:.16em;text-transform:uppercase}
  .eyebrow::after{content:"";flex:1;height:2px;background:currentColor;opacity:.18}
  h1{font-family:${HEAD};font-weight:800;letter-spacing:-.035em;margin:0}
  .body{font-size:30px;line-height:1.42;margin:22px 0 0}
  .cta{display:inline-flex;align-items:center;gap:14px;border-radius:999px;padding:22px 38px;
    font-family:${HEAD};font-size:34px;font-weight:800;letter-spacing:-.02em;margin:26px 0 0;align-self:flex-start}
  .site{margin:auto 0 0;padding:26px 0 0;font-size:22px;letter-spacing:.04em}
  .stripe.bottom{top:auto;bottom:0}
  .stripe{z-index:4}
  ${css}
</style>
</head>
<body>
<div class="poster">
${content}
</div>
</body>
</html>
`

/* ---------------------------------------------------------------- poster 1 */
const p1 = frame(
  'PetLyfe — launch poster 1',
  `:root{--fade:${CREAM}}
  .poster{background:${CREAM};display:flex;align-items:center;justify-content:center}
  .mark{width:620px}
  .stamp{top:auto;right:105px;bottom:105px;background:#E5EDDF;color:#145C42}`,
  `<div class="stripe" aria-hidden="true"><span style="background:${LIME}"></span><span style="background:${ORANGE}"></span><span style="background:${FOREST}"></span></div>
   <div class="blobs" aria-hidden="true"><span class="blob a" style="background:rgba(200,243,154,.85)"></span><span class="blob b" style="background:rgba(232,169,176,.72)"></span><span class="blob c" style="background:rgba(242,138,60,.3)"></span></div>
   <span class="stamp"><span>Launching soon</span></span>
   <div class="mark">${logo(Math.round((620 * 182.5) / 1000), light)}</div>`,
)

/* ---------------------------------------------------------------- poster 2 */
const p2 = frame(
  'PetLyfe — launch poster 2',
  `:root{--fade:${CREAM}}
  .poster{background:${CREAM};display:flex;flex-direction:column;padding:64px 76px 34px}
  .shot{height:560px}
  .panel{flex:1;display:flex;flex-direction:column;padding:34px 0 0}
  .stamp{top:42px;right:48px;background:#E5EDDF;color:#145C42}
  h1{font-size:82px;line-height:1.02;color:${INK}}
  h1 em{font-style:normal;display:block;width:fit-content;color:${FOREST};box-shadow:inset 0 -.16em 0 ${LIME}}
  .body{color:${MUTED};max-width:840px;margin-top:18px}
  .offer{font-size:27px;font-weight:800;color:${FOREST};margin:18px 0 0}
  .cta{background:${FOREST};color:${CREAM};margin-top:22px}
  .site{color:${MUTED}}`,
  `<div class="stripe" aria-hidden="true"><span style="background:${LIME}"></span><span style="background:${ORANGE}"></span><span style="background:${FOREST}"></span></div>
   <div class="stripe bottom" aria-hidden="true"><span style="background:${FOREST}"></span><span style="background:${ORANGE}"></span><span style="background:${LIME}"></span></div>
   <div class="blobs" aria-hidden="true"><span class="blob a" style="background:rgba(200,243,154,.85)"></span><span class="blob b" style="background:rgba(232,169,176,.72)"></span><span class="blob c" style="background:rgba(242,138,60,.3)"></span></div>
   <span class="stamp"><span>Launching soon</span></span>
   <div class="shot"><img src="../social/photos/launch-puggle.jpg" alt="A puggle looking at the camera against a pale background"></div>
   <div class="panel">
     <h1>The vet asks for the file.<em>You already have it.</em></h1>
     <p class="body">Photo, microchip, jabs and the lost-pet poster: one record, on your phone, ready in one tap.</p>
     <p class="offer">First 25 on the list: Plus for life for R49, once.</p>
     <p class="cta">Join the waitlist →</p>
     <p class="site">petlyfe.co.za/launch</p>
   </div>`,
)

/* ---------------------------------------------------------------- poster 3 */
const p3 = frame(
  'PetLyfe — launch poster 3',
  `:root{--fade:${LIME}}
  .poster{background:${LIME};display:flex;flex-direction:column;padding:64px 76px 34px}
  .shot{height:530px}
  .shot::after{background:linear-gradient(180deg,rgba(200,243,154,0) 76%,${LIME} 100%)}
  .panel{flex:1;display:flex;flex-direction:column;padding:28px 0 0}
  .stamp{top:42px;left:48px;background:${FOREST};color:#F7F7F2}
  h1{font-size:92px;line-height:.99;color:${FOREST}}
  h1 span{display:block}
  .price{display:flex;align-items:baseline;gap:16px;margin:20px 0 0}
  .price b{font-family:${HEAD};font-size:92px;font-weight:800;letter-spacing:-.05em;color:${ORANGE};line-height:.9}
  .price i{font-style:normal;font-size:28px;font-weight:700;color:${FOREST}}
  .body{font-size:28px;color:#24503C;max-width:860px;margin:16px 0 0}
  .cta{background:${FOREST};color:${CREAM};margin-top:22px}
  .site{color:#2E5A46}`,
  `<div class="stripe" aria-hidden="true"><span style="background:${CREAM}"></span><span style="background:${ORANGE}"></span><span style="background:${FOREST}"></span></div>
   <div class="stripe bottom" aria-hidden="true"><span style="background:${FOREST}"></span><span style="background:${ORANGE}"></span><span style="background:${LIME}"></span></div>
   <div class="blobs" aria-hidden="true"><span class="blob a" style="background:rgba(247,247,242,.88)"></span><span class="blob b" style="background:rgba(20,92,66,.16)"></span><span class="blob c" style="background:rgba(242,138,60,.34)"></span></div>
   <span class="stamp"><span>Waitlist offer</span></span>
   <div class="shot"><img src="../social/photos/hello.webp" alt="A white dog leaning into a hand scratching its cheek"></div>
   <div class="panel">
     <h1><span>First 25 in.</span><span>Plus for life.</span></h1>
     <div class="price"><b>R49</b><i>once, for life</i></div>
     <p class="body">Join before we open: every pet on one account, the reminders by email, and the vet papers in one place.</p>
     <p class="cta">Join the waitlist</p>
     <p class="site">petlyfe.co.za/launch</p>
   </div>`,
)

/* ---------------------------------------------------------------- poster 4 */
// The offer poster's replacement for the day the 25 places are gone.
const p4 = frame(
  'PetLyfe — launch poster 4 (offer closed)',
  `:root{--fade:${CREAM}}
  .poster{background:${CREAM};display:flex;flex-direction:column;padding:64px 76px 34px}
  .shot{height:560px}
  .panel{flex:1;display:flex;flex-direction:column;padding:34px 0 0}
  .stamp{top:42px;right:48px;background:#E8A9B0;color:#292D29}
  h1{font-size:92px;line-height:1;color:${FOREST}}
  h1 span{display:block}
  .body{color:${MUTED};max-width:820px;margin:20px 0 0}
  .cta{background:${FOREST};color:${CREAM};margin-top:24px}
  .site{color:${MUTED}}`,
  `<div class="stripe" aria-hidden="true"><span style="background:${LIME}"></span><span style="background:${ORANGE}"></span><span style="background:${FOREST}"></span></div>
   <div class="stripe bottom" aria-hidden="true"><span style="background:${FOREST}"></span><span style="background:${ORANGE}"></span><span style="background:${LIME}"></span></div>
   <div class="blobs" aria-hidden="true"><span class="blob a" style="background:rgba(200,243,154,.85)"></span><span class="blob b" style="background:rgba(232,169,176,.72)"></span><span class="blob c" style="background:rgba(242,138,60,.3)"></span></div>
   <span class="stamp"><span>Offer closed</span></span>
   <div class="shot"><img src="../social/photos/walk.jpg" alt="A person walking a small poodle on a lead along a sunny street"></div>
   <div class="panel">
     <h1><span>The 25 are in.</span><span>Join the list.</span></h1>
     <p class="body">The waitlist offer is closed. Join the list and we will tell you the moment PetLyfe opens, so your pet's record is ready from day one.</p>
     <p class="cta">Join the waitlist</p>
     <p class="site">petlyfe.co.za/launch</p>
   </div>`,
)

await mkdir('posters', { recursive: true })
await mkdir('public/launch-posters', { recursive: true })

const posters = [
  { id: 'launch-01-logo', html: p1 },
  { id: 'launch-02-file', html: p2 },
  { id: 'launch-03-offer', html: p3 },
  { id: 'launch-04-closed', html: p4 },
]

const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1080, height: 1350 }, deviceScaleFactor: 1 })
for (const p of posters) {
  const file = path.resolve('posters', p.id + '.html')
  await writeFile(file, p.html)
  await page.goto('file://' + file, { waitUntil: 'networkidle' })
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(250)
  const png = await page.screenshot({ clip: { x: 0, y: 0, width: 1080, height: 1350 } })
  await writeFile(path.join('posters', p.id + '.png'), png)
  await sharp(png)
    .resize({ width: 1080 })
    .jpeg({ quality: 92, chromaSubsampling: '4:4:4', mozjpeg: true })
    .toFile(path.join('public/launch-posters', p.id + '.jpg'))
  console.log('poster', p.id)
}
await browser.close()
