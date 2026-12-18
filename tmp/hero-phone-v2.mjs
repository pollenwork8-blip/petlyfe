// Build a phone hero: the kitten and the dog side by side at the top, on white.
import sharp from 'sharp'

const src = 'public/launch/hero-phone.jpg'
const out = process.argv[2] || 'tmp/hero-phone-v2.jpg'
const HEAD = Number(process.argv[3] || 400)

async function head(box) {
  return sharp(src).extract(box).trim({ threshold: 12 }).png().toBuffer({ resolveWithObject: true })
}

const cat = await head({ left: 0, top: 235, width: 585, height: 505 })
const dog = await head({ left: 150, top: 745, width: 750, height: 760 })

console.log('cat', cat.info.width, cat.info.height, 'dog', dog.info.width, dog.info.height)

const fit = async (buf, h) => {
  const meta = await sharp(buf).metadata()
  const w = Math.round((meta.width / meta.height) * h)
  return { buf: await sharp(buf).resize(w, h, { fit: 'fill' }).png().toBuffer(), w, h }
}

const c = await fit(cat.data, HEAD)
const d = await fit(dog.data, HEAD)

console.log('cat fit', c.w, c.h, 'dog fit', d.w, d.h)

await sharp({ create: { width: 900, height: 1960, channels: 3, background: '#ffffff' } })
  .composite([
    { input: c.buf, left: 10, top: 70 },
    { input: d.buf, left: 900 - d.w - 10, top: 70 },
  ])
  .jpeg({ quality: 84, progressive: true, mozjpeg: true })
  .toFile(out)

console.log('wrote', out)
