// Prints the image URLs a page offers, so a venue with a JS gallery can be
// checked against its raw markup and JSON. Not committed.
const UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122 Safari/537.36'
const page = process.argv[2]
const res = await fetch(page, { headers: { 'user-agent': UA } })
console.log(page, res.status, res.headers.get('content-type'))
if (!res.ok) process.exit(0)
const html = await res.text()
const set = new Set()
for (const m of html.matchAll(/https?:\/\/[^"'\\\s)>]+?\.(?:jpe?g|png|webp)(?:\?[^"'\\\s)>]*)?/gi)) set.add(m[0])
for (const m of html.matchAll(/\/\/[^"'\\\s)>]+?\.(?:jpe?g|png|webp)(?:\?[^"'\\\s)>]*)?/gi)) set.add(m[0])
const list = [...set].filter((u) => !/logo|icon|favicon|svg/i.test(u))
console.log('found', list.length)
console.log(list.slice(0, Number(process.argv[3] || 12)).join('\n'))
