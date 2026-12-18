// Turn the fresh captures in tmp/new-shots into the site mockups and the
// social screen images.
import sharp from 'sharp'
import { copyFile, mkdir } from 'node:fs/promises'
import path from 'node:path'

const src = 'tmp/new-shots'

// 1. Homepage phone mockups: 760 × 1555 WebP, light and dark.
const home = [
  'activity',
  'vaccines',
  'budget',
  'profile',
  'friends',
  'market',
  'shop',
]
for (const name of home) {
  for (const suffix of ['', '-dark']) {
    const input = path.join(src, `app-${name}${suffix}.png`)
    const output = path.join('public', 'home', `app-${name}${suffix}.webp`)
    await sharp(input)
      .resize(760, 1555, { fit: 'fill' })
      .webp({ quality: 82, effort: 5 })
      .toFile(output)
    console.log('homepage', output)
  }
}

// 2. Social app screens: 390 × 844 PNG.
const social = [
  'activity',
  'budget',
  'files',
  'market',
  'neighbourhood',
  'profile',
  'safety',
  'shop',
  'shop-joined',
  'shop-waitlist',
  'vax',
  'wallet',
]
const socialDir = path.join('social', 'screens')
const liveDir = path.join('public', 's', '87dc6e6e970f3a14', 'screens')
await mkdir(socialDir, { recursive: true })
await mkdir(liveDir, { recursive: true })
for (const name of social) {
  const input = path.join(src, `${name}.png`)
  const meta = await sharp(input).metadata()
  if (meta.width !== 390 || meta.height !== 844) {
    throw new Error(`${name}.png is ${meta.width}x${meta.height}, expected 390x844`)
  }
  await copyFile(input, path.join(socialDir, `${name}.png`))
  await copyFile(input, path.join(liveDir, `${name}.png`))
  console.log('screen', name)
}
