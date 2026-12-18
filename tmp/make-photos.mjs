// Writes src/lib/photos.ts from the folders the grab scripts filled.
import fs from 'node:fs'

const scan = (dir, base) => {
  const out = {}
  for (const id of fs.readdirSync(dir)) {
    const p = dir + '/' + id
    if (!fs.statSync(p).isDirectory()) continue
    const files = fs
      .readdirSync(p)
      .filter((f) => /\.(jpe?g|png|webp)$/i.test(f))
      .sort((a, b) => parseInt(a) - parseInt(b))
    if (files.length) out[id] = files.map((f) => base + id + '/' + f)
  }
  return out
}

const places = scan('public/home/places', '/home/places/')
const groomers = scan('public/market/groomers', '/market/groomers/')

const head = [
  '/**',
  " * Extra photos for each place and groomer, taken from the venue's own website.",
  ' * A place shows its main photo first, then these; the photo slider steps through',
  ' * the set. Sources are listed in public/home/places/CREDITS.md and',
  ' * public/market/groomers/CREDITS.md.',
  ' */',
].join('\n')

fs.writeFileSync(
  'src/lib/photos.ts',
  head +
    '\nexport const PLACE_PHOTOS: Record<string, string[]> = ' +
    JSON.stringify(places, null, 2) +
    '\n\nexport const GROOMER_PHOTOS: Record<string, string[]> = ' +
    JSON.stringify(groomers, null, 2) +
    '\n',
)
console.log(Object.entries(places).map(([k, v]) => k + ':' + v.length).join(' '))
console.log(Object.entries(groomers).map(([k, v]) => k + ':' + v.length).join(' '))
