// Downloads free-licence photos from Wikimedia Commons with their credit, so a
// park with no site of its own still gets real photos. Not committed.
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs'
import path from 'node:path'

const UA = 'PetLyfePhotoSourcing/1.0 (contact: petlyfe.co.za)'
const jobs = JSON.parse(process.argv[2])
const out = []

const api = (titles) =>
  JSON.parse(
    execFileSync(
      'curl',
      [
        '-s',
        '--max-time',
        '40',
        '-A',
        UA,
        'https://commons.wikimedia.org/w/api.php?action=query&format=json&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=1400&titles=' +
          encodeURIComponent(titles.join('|')),
      ],
      { maxBuffer: 20 * 1024 * 1024 },
    ).toString(),
  )

for (const job of jobs) {
  const dir = path.join('public/home/places', job.id)
  mkdirSync(dir, { recursive: true })
  const data = api(job.titles)
  const pages = Object.values(data.query?.pages || {})
  const rows = []
  for (const p of pages) {
    const info = p.imageinfo?.[0]
    if (!info) continue
    const meta = info.extmetadata || {}
    const strip = (s) => (s || '').replace(/<[^>]+>/g, '').trim()
    const file = String(rows.length + 1) + '.jpg'
    execFileSync('curl', ['-sL', '--max-time', '60', '-A', UA, '-o', path.join(dir, file), info.thumburl])
    const buf = readFileSync(path.join(dir, file))
    if (buf.length < 20_000) continue
    rows.push({
      file,
      title: p.title,
      author: strip(meta.Artist?.value),
      licence: strip(meta.LicenseShortName?.value),
      licenceUrl: strip(meta.LicenseUrl?.value),
      page: info.descriptionurl,
      kb: Math.round(buf.length / 1024),
    })
  }
  out.push({ id: job.id, rows })
  console.log(job.id, rows.length, rows.map((r) => r.kb + 'k ' + r.licence).join(' | '))
}
writeFileSync('tmp/commons-report.json', JSON.stringify(out, null, 2))
