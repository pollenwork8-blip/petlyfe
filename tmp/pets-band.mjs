// Build the phone hero: the kitten and the puppy side by side, on white.
// Crops end below each chin; an alpha mask melts the chest into the page,
// so no hard edge shows behind the headline.
import sharp from 'sharp'

const src = 'tmp/hero-phone-source.jpg'
const out = process.argv[2] || 'public/launch/hero-phone.jpg'
const H = Number(process.argv[3] || 460)
const GUT = Number(process.argv[4] || 55)

const cut = async (box) => sharp(src).extract(box).toBuffer()

const melt = async (buf, h, from) => {
  const m = await sharp(buf).metadata()
  const w = Math.round((m.width / m.height) * h)
  const png = await sharp(buf).resize(w, h, { fit: 'fill' }).ensureAlpha().png().toBuffer()
  const mask = Buffer.from(
    `<svg width="${w}" height="${h}" xmlns="http://www.w3.org/2000/svg"><defs>` +
      `<linearGradient id="m" x1="0" y1="0" x2="0" y2="1">` +
        `<stop offset="${from}" stop-color="#fff" stop-opacity="1"/>` +
        `<stop offset="1" stop-color="#fff" stop-opacity="0"/>` +
      `</linearGradient></defs>` +
      `<rect width="${w}" height="${h}" fill="url(#m)"/></svg>`,
  )
  return { buf: await sharp(png).composite([{ input: mask, blend: 'dest-in' }]).png().toBuffer(), w }
}

// Kitten: ear tips at y 145, chin at y 700. Melt from y 705.
const cat = await melt(await cut({ left: 0, top: 128, width: 562, height: 650 }), H, 0.885)
// Puppy: ear tips at y 727, chin at y 1455. Melt from y 1435.
const dog = await melt(await cut({ left: 118, top: 700, width: 782, height: 830 }), H, 0.885)

const width = cat.w + GUT + dog.w
const height = H + 22

const dogLeft = cat.w + GUT
const fadeR = 30

const svg = Buffer.from(
  `<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg"><defs>` +
    `<linearGradient id="catR" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff" stop-opacity="1"/></linearGradient>` +
    `<linearGradient id="dogL" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="1"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>` +
  `</defs>` +
  `<rect x="${cat.w - fadeR}" y="0" width="${fadeR}" height="${height}" fill="url(#catR)"/>` +
  `<rect x="${dogLeft}" y="0" width="${fadeR}" height="${height}" fill="url(#dogL)"/>` +
  `</svg>`,
)

await sharp({ create: { width, height, channels: 3, background: '#ffffff' } })
  .composite([
    { input: cat.buf, left: 0, top: 8 },
    { input: dog.buf, left: dogLeft, top: 2 },
    { input: svg, left: 0, top: 0 },
  ])
  .jpeg({ quality: 88, progressive: true, mozjpeg: true })
  .toFile(out)

console.log('wrote', out, width, height, 'cat', cat.w, 'dog', dog.w)
