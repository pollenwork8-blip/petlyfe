import { readdir, mkdir, stat } from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'
const token = '87dc6e6e970f3a14'
const outDir = path.join('public', 's', token, 'exports')
await mkdir(outDir, { recursive: true })
const names = (await readdir('social/exports')).filter((n) => n.endsWith('.png'))
let count = 0
for (const name of names) {
  await sharp(path.join('social/exports', name))
    .resize({ width: 1080 })
    .jpeg({ quality: 92, chromaSubsampling: '4:4:4', mozjpeg: true })
    .toFile(path.join(outDir, name.replace(/\.png$/, '.jpg')))
  count++
}
console.log('JPG=' + count)
