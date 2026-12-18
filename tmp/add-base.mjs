// Fix relative links on the copied pages: the live URL drops index.html.
import { readdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'

const token = '87dc6e6e970f3a14'
const root = path.join('public', 's', token)

async function setBase(file, base) {
  let html = await readFile(file, 'utf8')
  if (html.includes('<base ')) return
  const tag = `<base href="/s/${token}/${base}">`
  html = html.replace('<meta name="robots" content="noindex, nofollow">', `<meta name="robots" content="noindex, nofollow">\n${tag}`)
  await writeFile(file, html)
  console.log('base', base, path.basename(file))
}

await setBase(path.join(root, 'index.html'), '')
for (const dir of ['posts', 'carousels']) {
  for (const name of await readdir(path.join(root, dir))) {
    if (name.endsWith('.html')) await setBase(path.join(root, dir, name), `${dir}/`)
  }
}
