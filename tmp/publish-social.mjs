// Copy the social preview into public/ under a secret path and shrink the exports.
import { mkdir, cp, readdir, readFile, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import crypto from 'node:crypto'
import path from 'node:path'
import sharp from 'sharp'

const src = 'social'
const token = crypto.randomBytes(8).toString('hex')
const out = path.join('public', 's', token)

if (existsSync(out)) throw new Error('path already exists')
await mkdir(path.join(out, 'exports'), { recursive: true })

for (const name of ['index.html', 'captions.md', 'calendar.md']) {
  await cp(path.join(src, name), path.join(out, name))
}
for (const dir of ['posts', 'carousels', 'screens', 'photos']) {
  await cp(path.join(src, dir), path.join(out, dir), { recursive: true })
}

const exports_ = await readdir(path.join(src, 'exports'))
let count = 0
for (const name of exports_) {
  if (!name.endsWith('.png')) continue
  await sharp(path.join(src, 'exports', name))
    .resize({ width: 720, withoutEnlargement: true })
    .jpeg({ quality: 82, mozjpeg: true })
    .toFile(path.join(out, 'exports', name.replace(/\.png$/, '.jpg')))
  count++
}

// Point the page at the smaller files.
let html = await readFile(path.join(out, 'index.html'), 'utf8')
html = html.replace(/exports\/([A-Za-z0-9-]+)\.png/g, 'exports/$1.jpg')
html = html.replace('<head>', '<head>\n<meta name="robots" content="noindex, nofollow">')
await writeFile(path.join(out, 'index.html'), html)

// Keep the inner pages out of search engines too.
for (const dir of ['posts', 'carousels']) {
  for (const name of await readdir(path.join(out, dir))) {
    if (!name.endsWith('.html')) continue
    const file = path.join(out, dir, name)
    let page = await readFile(file, 'utf8')
    if (!page.includes('name="robots"')) {
      page = page.replace('<head>', '<head>\n<meta name="robots" content="noindex, nofollow">')
      await writeFile(file, page)
    }
  }
}

console.log(`TOKEN=${token}`)
console.log(`FILES=${count}`)
console.log(`LINK=/s/${token}/index.html`)
