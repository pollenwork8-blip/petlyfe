// Copy the rebuilt social pages into the private live folder, keeping the base
// path, the noindex tag and the smaller jpgs.
import { readdir, readFile, writeFile, copyFile, rm } from 'node:fs/promises'
import path from 'node:path'

const token = '87dc6e6e970f3a14'
const root = path.join('public', 's', token)

async function page(file, base) {
  let html = await readFile(file, 'utf8')
  html = html.replace(/exports\/([A-Za-z0-9-]+)\.png/g, 'exports/$1.jpg').replace(/Open PNG/g, 'Open JPG')
  const tags = `<meta name="robots" content="noindex, nofollow">\n<base href="/s/${token}/${base}">`
  html = html.replace(/<meta name="robots"[^>]*>(\n<base[^>]*>)?/, tags)
  if (!html.includes('name="robots"')) html = html.replace('<head>', `<head>\n${tags}`)
  return html
}

await writeFile(path.join(root, 'index.html'), await page('social/index.html', ''))
for (const dir of ['posts', 'carousels']) {
  const names = await readdir(path.join(root, dir))
  const fresh = new Set(await readdir(path.join('social', dir)))
  for (const name of names) {
    if (!name.endsWith('.html')) continue
    if (!fresh.has(name)) { await rm(path.join(root, dir, name)); console.log('removed stale', dir, name); continue }
    const html = await page(path.join('social', dir, name), `${dir}/`)
    await writeFile(path.join(root, dir, name), html)
  }
  for (const name of fresh) {
    if (!name.endsWith('.html') || names.includes(name)) continue
    const html = await page(path.join('social', dir, name), `${dir}/`)
    await writeFile(path.join(root, dir, name), html)
    console.log('added to live copy', dir, name)
  }
}
for (const name of ['captions.md', 'calendar.md']) {
  let text = await readFile(path.join('social', name), 'utf8')
  if (name === 'captions.md') text = text.replace(/exports\/([A-Za-z0-9-]+)\.png/g, 'exports/$1.jpg')
  await writeFile(path.join(root, name), text)
}
console.log('synced')
