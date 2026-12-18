// Builds the launch-readiness PDF report for PetLyfe.
// Usage: node scripts/build-launch-report.mjs [outfile]
import PDFDocument from 'pdfkit'
import { createWriteStream, mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'

const OUT = resolve(process.argv[2] ?? 'artifacts/PetLyfe-launch-checklist.pdf')
mkdirSync(dirname(OUT), { recursive: true })

const C = {
  ink: '#23281F',
  forest: '#145C42',
  muted: '#5A6157',
  line: '#DCDCD2',
  cream: '#F7F5EC',
  lime: '#C8F39A',
  orange: '#B4530A',
  red: '#9B1C1C',
  gold: '#8A6D00',
}

const PAGE = { w: 595.28, h: 841.89 }
const M = 52
const CONTENT = PAGE.w - M * 2
const TOP = M
const BOTTOM = PAGE.h - 64

const doc = new PDFDocument({
  size: 'A4',
  margin: M,
  bufferPages: true,
  info: {
    Title: 'PetLyfe — launch checklist',
    Author: 'PetLyfe',
    Subject: 'Launch readiness report for petlyfe.co.za',
    Keywords: 'launch, checklist, PWA, Supabase, deployment',
  },
})

doc.pipe(createWriteStream(OUT))

const fonts = { body: 'Helvetica', bold: 'Helvetica-Bold', italic: 'Helvetica-Oblique' }

function text(str, opts = {}) {
  const { size = 9.5, font = fonts.body, color = C.ink, width = CONTENT, x = M, gap = 2.6, align = 'left' } = opts
  doc.font(font).fontSize(size).fillColor(color)
  const h = doc.heightOfString(str, { width, lineGap: gap, align })
  if (doc.y + h > BOTTOM) doc.addPage()
  doc.text(str, x, doc.y, { width, lineGap: gap, align })
  doc.y += opts.after ?? 0
}

function h1(label) {
  doc.addPage()
  const parts = /^(\d+)\.\s*(.+)$/.exec(label)
  const kicker = parts ? `SECTION ${parts[1].padStart(2, '0')}` : 'PETLYFE'
  const title = parts ? parts[2] : label
  doc.font(fonts.bold).fontSize(7.8).fillColor(C.forest)
  doc.text(kicker, M, TOP, { width: CONTENT, characterSpacing: 1.1 })
  doc.moveDown(0.45)
  doc.font(fonts.bold).fontSize(19).fillColor(C.ink)
  doc.text(title, M, doc.y, { width: CONTENT })
  doc.moveDown(0.15)
  doc.rect(M, doc.y, 42, 2.4).fill(C.lime)
  doc.y += 14
}

function h2(str) {
  const need = 30
  if (doc.y + need > BOTTOM) doc.addPage()
  doc.y += 5
  doc.font(fonts.bold).fontSize(11).fillColor(C.forest)
  doc.text(str, M, doc.y, { width: CONTENT })
  doc.y += 4
}

function bullets(items, opts = {}) {
  const size = opts.size ?? 9.5
  for (const item of items) {
    doc.font(fonts.body).fontSize(size)
    const indent = 13
    const h = doc.heightOfString(item, { width: CONTENT - indent, lineGap: 2.6 })
    if (doc.y + h + 3 > BOTTOM) doc.addPage()
    const y = doc.y
    doc.fillColor(C.forest).circle(M + 3, y + size * 0.42, 1.9).fill()
    doc.fillColor(C.ink).text(item, M + indent, y, { width: CONTENT - indent, lineGap: 2.6 })
    doc.y = y + h + 3.4
  }
  doc.y += opts.after ?? 2
}

function kv(rows) {
  for (const [k, v] of rows) {
    doc.font(fonts.body).fontSize(9)
    const hk = doc.heightOfString(k, { width: 128 })
    doc.font(fonts.body).fontSize(9.5)
    const hv = doc.heightOfString(v, { width: CONTENT - 138, lineGap: 2.2 })
    const h = Math.max(hk, hv)
    if (doc.y + h > BOTTOM) doc.addPage()
    const y = doc.y
    doc.fillColor(C.muted).text(k, M, y, { width: 128 })
    doc.fillColor(C.ink).text(v, M + 138, y, { width: CONTENT - 138, lineGap: 2.2 })
    doc.y = y + h + 5
    doc.moveTo(M, doc.y - 2.5).lineTo(M + CONTENT, doc.y - 2.5).lineWidth(0.4).stroke(C.line)
  }
  doc.y += 6
}

function callout(title, body) {
  doc.font(fonts.body).fontSize(9.2)
  const bodyH = doc.heightOfString(body, { width: CONTENT - 26, lineGap: 2.6 })
  const h = bodyH + 30
  if (doc.y + h > BOTTOM) doc.addPage()
  const y = doc.y
  doc.rect(M, y, CONTENT, h).fill(C.cream)
  doc.rect(M, y, 3, h).fill(C.forest)
  doc.font(fonts.bold).fontSize(8).fillColor(C.forest)
  doc.text(title.toUpperCase(), M + 14, y + 9, { width: CONTENT - 26, characterSpacing: 0.4 })
  doc.font(fonts.body).fontSize(9.2).fillColor(C.ink)
  doc.text(body, M + 14, y + 21, { width: CONTENT - 26, lineGap: 2.6 })
  doc.y = y + h + 12
}

const STATUS_COLOR = {
  Ready: C.forest,
  'Do first': C.orange,
  Confirm: C.gold,
  Later: C.muted,
  Missing: C.red,
}

function table({ head, widths, rows, statusCol = -1, size = 8.6 }) {
  const pad = 5.5
  const widthsAbs = widths.map((w) => (w / widths.reduce((a, b) => a + b, 0)) * CONTENT)
  const rowHeight = (cells) => {
    let h = 0
    cells.forEach((cell, i) => {
      doc.font(i === statusCol ? fonts.bold : fonts.body).fontSize(size)
      h = Math.max(h, doc.heightOfString(String(cell), { width: widthsAbs[i] - pad * 2, lineGap: 1.8 }))
    })
    return h + pad * 2
  }
  const drawHead = () => {
    if (doc.y + 24 > BOTTOM) doc.addPage()
    const y = doc.y
    doc.rect(M, y, CONTENT, 20).fill(C.forest)
    let x = M
    head.forEach((label, i) => {
      doc.font(fonts.bold).fontSize(7.4).fillColor('#FFFFFF')
      doc.text(label.toUpperCase(), x + pad, y + 7, { width: widthsAbs[i] - pad * 2, characterSpacing: 0.3 })
      x += widthsAbs[i]
    })
    doc.y = y + 20
  }
  drawHead()
  rows.forEach((cells, index) => {
    const h = rowHeight(cells)
    if (doc.y + h > BOTTOM) {
      doc.addPage()
      drawHead()
    }
    const y = doc.y
    if (index % 2 === 1) doc.rect(M, y, CONTENT, h).fill('#FBFAF4')
    let x = M
    cells.forEach((cell, i) => {
      const isStatus = i === statusCol
      doc.font(isStatus ? fonts.bold : fonts.body).fontSize(size).fillColor(isStatus ? STATUS_COLOR[cell] ?? C.ink : C.ink)
      doc.text(String(cell), x + pad, y + pad, { width: widthsAbs[i] - pad * 2, lineGap: 1.8 })
      x += widthsAbs[i]
    })
    doc.y = y + h
    doc.moveTo(M, doc.y).lineTo(M + CONTENT, doc.y).lineWidth(0.4).stroke(C.line)
  })
  doc.y += 12
}

function quote(str) {
  doc.font(fonts.italic).fontSize(8.8).fillColor(C.muted)
  const h = doc.heightOfString(str, { width: CONTENT - 16, lineGap: 2.4 })
  if (doc.y + h > BOTTOM) doc.addPage()
  const y = doc.y
  doc.rect(M, y, 1.6, h).fill(C.line)
  doc.text(str, M + 12, y, { width: CONTENT - 16, lineGap: 2.4 })
  doc.y = y + h + 10
}

function kpis(items) {
  const gap = 9
  const w = (CONTENT - gap * (items.length - 1)) / items.length
  const h = 54
  if (doc.y + h > BOTTOM) doc.addPage()
  const y = doc.y
  items.forEach((item, i) => {
    const x = M + i * (w + gap)
    doc.rect(x, y, w, h).fill(C.cream)
    doc.font(fonts.bold).fontSize(12.5).fillColor(C.forest)
    doc.text(item[0], x + 10, y + 10, { width: w - 20 })
    doc.font(fonts.body).fontSize(7.4).fillColor(C.muted)
    doc.text(item[1], x + 10, y + 29, { width: w - 20, lineGap: 1.6 })
  })
  doc.y = y + h + 14
}

function contents(items) {
  doc.font(fonts.bold).fontSize(7.8).fillColor(C.forest)
  doc.text('IN THIS REPORT', M, doc.y, { width: CONTENT, characterSpacing: 1 })
  doc.y += 14
  const colW = (CONTENT - 24) / 2
  const half = Math.ceil(items.length / 2)
  const startY = doc.y
  items.forEach((item, i) => {
    const col = i < half ? 0 : 1
    const row = i < half ? i : i - half
    const x = M + col * (colW + 24)
    const y = startY + row * 14
    doc.font(fonts.bold).fontSize(7.4).fillColor(C.forest)
    doc.text(item[0], x, y + 0.6, { width: 18 })
    doc.font(fonts.body).fontSize(8.6).fillColor(C.ink)
    doc.text(item[1], x + 20, y, { width: colW - 20 })
  })
  doc.y = startY + half * 14 + 8
}

function code(lines) {
  const h = lines.length * 12 + 16
  if (doc.y + h > BOTTOM) doc.addPage()
  const y = doc.y
  doc.rect(M, y, CONTENT, h).fill('#1E241E')
  lines.forEach((line, i) => {
    doc.font('Courier').fontSize(8).fillColor('#DCEEE0')
    doc.text(line, M + 11, y + 9 + i * 12, { width: CONTENT - 22 })
  })
  doc.y = y + h + 12
}

// ---------------- cover ----------------
doc.rect(0, 0, PAGE.w, 300).fill(C.forest)
doc.rect(0, 300, PAGE.w, 5).fill(C.lime)
doc.font(fonts.bold).fontSize(8.4).fillColor(C.lime)
doc.text('L A U N C H   R E A D I N E S S   R E V I E W', M, 66, { width: CONTENT })
doc.font(fonts.bold).fontSize(30).fillColor('#FFFFFF')
doc.text('PetLyfe', M, 96, { width: CONTENT })
doc.font(fonts.body).fontSize(20).fillColor('#EAF3E4')
doc.text('Launch checklist', M, 136, { width: CONTENT })
doc.font(fonts.body).fontSize(10).fillColor('#CDE3D6')
doc.text('The web app, the public site and the installable app at petlyfe.co.za', M, 168, { width: CONTENT - 80, lineGap: 3 })
doc.font(fonts.bold).fontSize(8).fillColor(C.lime)
doc.text('8 DECEMBER 2026', M, 240, { width: CONTENT })

doc.y = 340
doc.font(fonts.body).fontSize(9.5).fillColor(C.muted)
doc.text(
  'This report is compiled from the repository as it stands and from the live deployment checked on 8 December 2026. It lists what ships, how it is wired, what was verified, what was not, and the order to close the remaining gaps in before you announce the site.',
  M,
  doc.y,
  { width: CONTENT - 40, lineGap: 3.4 },
)
doc.y += 26
kv([
  ['Prepared for', 'PetLyfe Group (Pty) Ltd'],
  ['Product', 'PetLyfe — pet records, tracker, community and shop'],
  ['Reviewed build', 'Production deployment of 8 December 2026, 15:20 UTC'],
  ['Live address', 'https://www.petlyfe.co.za (custom domain) · freebuff.page (platform URL)'],
  ['Verdict', 'Publishable — with four items to close first (section 9)'],
])
contents([
  ['01', 'Executive summary'],
  ['02', 'What ships'],
  ['03', 'How the addresses resolve'],
  ['04', 'Stack, build and hosting'],
  ['05', 'Accounts, data and sync'],
  ['06', 'Sign-in and email'],
  ['07', 'Installable app and offline'],
  ['08', 'Privacy, legal and the cookie notice'],
  ['09', 'The launch checklist'],
  ['10', 'What was actually checked'],
  ['11', 'Risks worth naming'],
  ['12', 'Runbook and open decisions'],
])

doc.font(fonts.body).fontSize(7.6).fillColor(C.muted)
doc.text(
  'Nothing in this document contains credentials. Configuration values are referred to by name only.',
  M,
  PAGE.h - 92,
  { width: CONTENT },
)

// ---------------- 1. executive summary ----------------
h1('1. Executive summary')
text(
  'PetLyfe is a React single-page app served as static files behind a small Cloudflare Worker, with a separate marketing homepage. The split you asked for is in place and live: the site root is the marketing page, the product lives at /app, sign-in and email links point at /app, and an app installed from the homepage opens at /app. The production environment is serving this build.',
)
kpis([
  ['11', 'app screens, lazy loaded per tab'],
  ['5', 'public HTML pages, plus the app shell'],
  ['62', 'files in the deployable build'],
  ['0', 'automated tests or CI checks'],
])
h2('What is done')
bullets([
  'Homepage at / with a compact cookie notice, install links and app entry points; /home now redirects to /.',
  'Product at /app, installable as a PWA, with a service worker that keeps the app shell available offline.',
  'Accounts, cloud sync and community features wired to Supabase; email templates repointed to /app.',
  'Privacy, terms, cookie and tracker pages in place, with a plain-language no-tracking stance.',
  'Production deploy succeeded and the live root and /app both answer 200 with the current build.',
])
h2('What still needs a person')
bullets([
  'The custom domain: at the last recorded check, www.petlyfe.co.za was pending DNS and had no certificate. Until the CNAME and verification record exist, petlyfe.co.za will not reach the site.',
  'Supabase auth settings: the site URL and redirect allowlist have not been read or confirmed. If /app is not allowed, confirmation and reset links fail or land on the wrong page.',
  'A real inbox test: sign up, confirm, reset and magic link have not been exercised end to end against live email.',
  'Database row-level security: the app relies on it for every account boundary; it has not been verified against the live database.',
])
callout(
  'The short verdict',
  'The build is ready to be seen by the public. Treat the four items above as the gate: none of them is code work in this repository, and three of them can be closed in an afternoon. Section 9 is the checklist to work through, in order.',
)

// ---------------- 2. scope ----------------
h1('2. What ships')
h2('Public surface')
table({
  head: ['Surface', 'Address', 'What it is', 'State'],
  widths: [22, 18, 42, 18],
  statusCol: 3,
  rows: [
    ['Homepage', '/', 'Marketing page: positioning, app screenshots, install and sign-in links, cookie notice', 'Ready'],
    ['App', '/app', 'The product: records, vaccines, files, safety, market, friends, shop, budget, account', 'Ready'],
    ['Tracker page', '/tracker', 'Product page for the 4G GPS collar with reservation and waitlist entry points', 'Ready'],
    ['Legal', '/privacy, /terms, /cookies', 'Policy pages, including a full list of what is stored in the browser', 'Confirm'],
    ['Install (PWA)', 'manifest + service worker', 'Add to Home Screen, standalone launch at /app, offline app shell', 'Ready'],
    ['Old home link', '/home', 'Permanent redirect to /', 'Ready'],
    ['Admin console', '/admin.html', 'Internal console, built separately with build:admin, not in the public deploy', 'Later'],
  ],
})
h2('Inside the app')
table({
  head: ['Screen', 'Tab', 'What it covers'],
  widths: [20, 17, 63],
  rows: [
    ['Map', 'landing', 'The landing screen, kept in the entry bundle because it is the first thing opened'],
    ['Activity', 'activity', 'Household care log: what was done for the pet, by whom and when'],
    ['Profile', 'profile', 'Pet identity: name, species, breed, photo, microchip and ID card'],
    ['Vaccines', 'vax', 'Vaccination history, due dates and photo capture of the card'],
    ['Records', 'wallet', 'The record wallet: visits, invoices, documents and reminders'],
    ['Files', 'files', 'Pet documents kept on the device and attached to the record'],
    ['Safety', 'safety', 'Lost-pet poster, alert details and saved safe places and hazards'],
    ['Market', 'market', 'Service providers with reviews and votes, and listing your own service'],
    ['Friends', 'neighbourhood', 'Neighbourhood groups, posts and the estate pet community'],
    ['Shop', 'shop', 'Tracker colours, reservation flow and a colour-specific waitlist. No payment is taken'],
    ['Budget', 'budget', 'Pet spending, expenses and category totals'],
    ['Account', 'settings', 'Details, handle, backup and restore, sign out'],
  ],
})
quote(
  'Screens are lazy loaded through one module map, with idle prefetch; the map stays in the entry bundle. The nav, the valid-tab check and the prefetch all read the same list, so a new screen is added in one place.',
)

// ---------------- 3. routes ----------------
h1('3. How the addresses resolve')
text(
  'The root is the marketing page and the product is a second HTML entry point. That choice keeps / behaving identically in local development, the preview and production, instead of depending on host rewrite rules that differ per provider.',
)
table({
  head: ['Request', 'Served by', 'Result'],
  widths: [20, 26, 54],
  rows: [
    ['/', 'index.html', 'Homepage, with cookie notice, install links and sign-in to /app'],
    ['/app and /app/', 'Worker maps to app.html', 'The app shell; the SPA then handles its own tabs'],
    ['/home and /home.html', 'Worker', '301 redirect to / (old address, old links and bookmarks)'],
    ['/manifest.webmanifest', 'Worker rewrites the JSON', 'Manifest with an absolute related-app id for the deployed origin'],
    ['/sw.js', 'Static asset', 'Service worker, scope /, app shell only'],
    ['/privacy /terms /cookies /tracker', 'Static HTML', 'Policy and product pages, each linked back to / and /app'],
    ['Unknown paths', 'SPA fallback', 'Check what a stranger sees; a mistyped URL should not render the app'],
    ['/admin.html', 'Admin build only', 'Internal console; excluded from the public build'],
  ],
})
h2('Search engine entry points')
bullets([
  'Canonical on the homepage is https://www.petlyfe.co.za/; the homepage is the only page advertising the app as the next step.',
  'sitemap.xml lists five URLs: /, /tracker, /privacy, /terms, /cookies. /app is correctly absent.',
  'robots.txt allows everything and points at the sitemap. A Google Search Console verification tag is in the homepage head.',
  'There are no Open Graph or Twitter card tags on the homepage, so shared links show a bare title and description until those are added.',
])

// ---------------- 4. stack ----------------
h1('4. Stack, build and hosting')
kv([
  ['Framework', 'React 18.3.1 with TypeScript 5.6.3, built by Vite 5.4.11'],
  ['Backend', '@supabase/supabase-js 2.120 against a Supabase project in the EU (eu-west-3)'],
  ['Hosting', 'Freebuff Sites: static assets plus a Worker, deployed with sites.deploy.json'],
  ['Build output', '3.6 MB across 62 files: two HTML entry points, split JS chunks, icons, legal CSS, manifest'],
  ['Source size', 'About 12,300 lines of TypeScript and TSX across screens, components, libs and the admin console'],
  ['Compatibility', 'Worker compatibility date 2026-10-01'],
])
h2('Commands')
code([
  'npm run dev           # local development, /app rewritten to the app entry',
  'npm run build         # tsc --noEmit, vite build, then the deploy guard',
  'npm run build:admin   # adds the admin console to the build',
  'npm run check:deploy  # validates sites.deploy.json and the built manifest',
])
h2('What the build guard enforces')
bullets([
  'A deploy must ship the Worker, not just the static folder, or the installed-app detection silently breaks.',
  'The Worker module must exist, be an ES module and handle /manifest.webmanifest with related_applications.',
  'The built manifest is checked alongside the deploy manifest, so a bad manifest fails the build rather than production.',
])
callout(
  'A gap worth knowing',
  'The build is typechecked and guarded, but there is no test runner, no linter and no CI pipeline. Every quality claim in this report comes from manual checks, not from a suite that will catch the next regression.',
)

// ---------------- 5. accounts and data ----------------
h1('5. Accounts, data and sync')
h2('How a record is stored')
bullets([
  'The app keeps its working copy in the browser, under one storage key, which is what makes it usable offline and instant on a second visit.',
  'A signed-in account also gets a cloud copy. The database function compares timestamps and only applies a write that is newer, so two devices cannot overwrite a newer record with an older one; a losing write is reported as stale rather than silently accepted.',
  'Files, posters and uploaded documents stay with the device; backups and exports are handled by the app rather than the database.',
  'Community place reviews and votes are their own tables, and a public handle is claimed through a database function so the unique key, not the browser, decides who gets it.',
])
table({
  head: ['Data', 'Where it lives', 'Boundary'],
  widths: [24, 34, 42],
  rows: [
    ['Pet records, orders, community state', 'app_state row per account', 'Row-level security, scoped to the signed-in user'],
    ['Waitlist entries', 'A waitlist table', 'Email plus tracker colour; also cached on the device'],
    ['Place reviews and votes', 'place_reviews, place_votes', 'Public reads, signed-in writes'],
    ['Pet Friends handle', 'Claimed through a database function', 'Unique across accounts, not per device'],
    ['Uploaded files', 'On the device', 'Not synced; export and backup are the user job'],
  ],
})
callout(
  'Verify before launch',
  'Row-level security is the only thing separating one household from another. Sign in as two test accounts, try to read each other data through the API, and confirm the second account sees nothing. This cannot be checked from the source alone.',
)

// ---------------- 6. auth ----------------
h1('6. Sign-in and email')
text(
  'Accounts are handled by Supabase Auth. The app has a create-account and sign-in screen, magic-link sign-in, password reset, a recovery-link mode that opens the set-a-new-password screen, and the email-confirmation return path.',
)
h2('What was changed for the homepage split')
bullets([
  'Confirmation and reset links now build their return address from the current origin plus /app, instead of the bare origin. Before the split this was the homepage.',
  'All nine email templates — six Supabase auth templates and three Resend messages — now send readers to https://www.petlyfe.co.za/app.',
  'The homepage forwards any auth token, code or error that still arrives at / to /app, so an old email or a provider default cannot strand a sign-in on the marketing page.',
])
h2('What must be confirmed in Supabase')
table({
  head: ['Setting', 'What it must contain', 'State'],
  widths: [30, 48, 22],
  statusCol: 2,
  rows: [
    ['Site URL', 'https://www.petlyfe.co.za', 'Confirm'],
    ['Redirect allowlist', 'https://www.petlyfe.co.za/app and the preview host plus /app', 'Confirm'],
    ['Sender domain', 'SPF, DKIM and DMARC on the sending domain, and a From address that matches it', 'Do first'],
    ['Email templates', 'The updated templates pasted into the Supabase dashboard', 'Confirm'],
    ['Rate limits and abuse', 'Sign-up and magic-link limits, plus a captcha decision for a public launch', 'Later'],
  ],
})
callout(
  'The one test that matters',
  'Create a real account with a real inbox from the live site, click the confirmation link on a phone, then reset the password from the same inbox. If either link lands anywhere other than the app at /app, the allowlist is the cause.',
)

// ---------------- 7. pwa ----------------
h1('7. Installable app and offline')
bullets([
  'The manifest declares id / and start_url /app, so a home-screen icon opens the product, not the marketing page; scope stays / because the app reads its own entry point and the manifest from the root.',
  'Icons cover 192, 512 and an SVG, with a cream background and forest theme colour for the splash and status bar.',
  'The homepage carries the Apple-specific metas and registers the service worker, so installing from the marketing page produces an app that opens at /app. A standalone launch of / is also handed to /app.',
  'The service worker is network-first for navigation with a four-second leash, falling back to the cached app shell on a weak signal, and it only ever caches /app as the shell so the homepage can never boot as the app.',
  'Old caches are deleted on activation, and the worker takes control immediately, so a new deploy is picked up without a reinstall.',
])
h2('To test by hand before launch')
bullets([
  'iPhone Safari: Add to Home Screen from the homepage, open the icon, confirm it opens /app full screen with the right icon and no browser chrome.',
  'Android Chrome: the same from the homepage, then open it in airplane mode to see the offline shell.',
  'Desktop Chrome: confirm the app is detected as installed and does not offer a second install prompt.',
  'Returning visitor: load the site, deploy a change, reload and confirm the new build appears rather than a stale cached one.',
])

// ---------------- 8. legal ----------------
h1('8. Privacy, legal and the cookie notice')
text(
  'The public position is unambiguous and consistent across the site: no advertising or tracking cookies, no analytics, no advertising identifiers. Records are kept in the browser so the app works offline and, for an account, in a Supabase database in the EU.',
)
bullets([
  'The homepage shows a small cookie notice until the reader accepts it. It states the no-tracking position, links the cookie policy, and remembers the answer on the device; if storage is blocked the notice stays out of the way rather than blocking the page.',
  'The notice is a disclosure, not a consent gate over the page: the homepage stays readable and scrollable behind it, and the app itself never shows it.',
  'The cookie page lists every storage key the app uses and how to clear it. The privacy page names Supabase in the EU, the offline copy, and the outside requests made by web fonts and sharing.',
  'Terms, privacy and cookie pages are dated and written in the same plain register as the rest of the site.',
])
h2('Still owed by a human')
table({
  head: ['Item', 'Why it matters', 'State'],
  widths: [26, 54, 20],
  statusCol: 2,
  rows: [
    ['Legal review of the three policies', 'They are public statements about data handling; a person should sign them off', 'Do first'],
    ['Company details and information officer', 'South African privacy law expects a named responsible party and a contact route', 'Do first'],
    ['Support and deletion route', 'A reader must be able to ask for an account and its records to be removed', 'Confirm'],
    ['Retention and backups', 'Decide how long a deleted account lingers in database backups', 'Later'],
  ],
})

// ---------------- 9. checklist ----------------
h1('9. The launch checklist')
text(
  'Work top to bottom. Group A is the gate: if any line is still open, the site can be seen but the launch announcement should wait. Group B is what you need in place on the day. Group C is the first two weeks, where the cost of a miss is a fix rather than an outage.',
)
h2('A. Before you announce')
table({
  head: ['Item', 'What good looks like', 'Status'],
  widths: [30, 52, 18],
  statusCol: 2,
  rows: [
    ['Production build', 'This build published; / shows the homepage and /app shows the app', 'Ready'],
    ['Custom domain', 'www.petlyfe.co.za answers over HTTPS with a valid certificate', 'Do first'],
    ['Supabase site URL', 'Site URL is the custom domain, not a freebuff.page address', 'Do first'],
    ['Redirect allowlist', '/app allowed for the live domain and the preview host', 'Do first'],
    ['Live email round trip', 'Sign-up, confirmation, reset and magic link all reach /app from a real inbox', 'Do first'],
    ['Sender authentication', 'SPF, DKIM and DMARC pass; mail lands in the inbox, not spam', 'Do first'],
    ['Row-level security', 'A second account cannot read the first account record through the API', 'Do first'],
    ['Legal sign-off', 'Privacy, terms and cookies reviewed, dated, with company and contact details', 'Do first'],
    ['Hosting and DNS access', 'Two people can reach the domain, hosting and database accounts; 2FA on all three', 'Do first'],
    ['Unknown paths', 'A mistyped URL shows a sensible page, not a broken app shell', 'Confirm'],
    ['Admin console', 'Either left out of the public build or behind real authentication', 'Confirm'],
    ['Cookie notice wording', 'Matches the policy exactly and is clear that no tracking happens', 'Confirm'],
  ],
})
h2('B. Day one')
table({
  head: ['Item', 'What good looks like', 'Status'],
  widths: [30, 52, 18],
  statusCol: 2,
  rows: [
    ['Uptime check', 'An outside monitor watching / and /app every five minutes, alerting a phone', 'Do first'],
    ['Rollback', 'You know the previous build and can republish it in minutes', 'Ready'],
    ['Error reporting', 'A decision: stay without it, or add a privacy-respecting error hook', 'Later'],
    ['Hosting headroom', 'Hosting allows 200k requests a month and 20k a day; this month used about 2,100', 'Confirm'],
    ['Database backups', 'Point-in-time recovery or daily backups confirmed, and a restore tried once', 'Confirm'],
    ['Support inbox', 'A monitored address linked from the site, with an answer for tracker pre-orders', 'Do first'],
    ['Sign-up volume', 'A decision on whether open sign-up needs a captcha or a waitlist at launch', 'Confirm'],
  ],
})
h2('C. First two weeks')
table({
  head: ['Item', 'What good looks like', 'Status'],
  widths: [30, 52, 18],
  statusCol: 2,
  rows: [
    ['Device matrix', 'iPhone Safari, Android Chrome, desktop Chrome, Safari, Edge and Firefox, signed in and out', 'Later'],
    ['Accessibility pass', 'Keyboard only, visible focus, contrast, screen reader on sign-in and records', 'Later'],
    ['Performance measurement', 'Real largest-contentful-paint and layout-shift numbers on a throttled phone', 'Later'],
    ['Social preview tags', 'Open Graph and Twitter tags, with an image, so shared links do not look bare', 'Missing'],
    ['Search Console', 'Sitemap submitted, coverage checked, the verification tag kept', 'Later'],
    ['Automated tests', 'A smoke test for /, /app, the cookie notice and sign-in, run on every build', 'Missing'],
    ['Analytics decision', 'Either a deliberate no-analytics position or a privacy-safe aggregate count', 'Later'],
    ['Waitlist pipeline', 'Entries reach a person or a list, not only the device; storage key renamed from its old name', 'Confirm'],
    ['Copy and claims', 'Prices, the launch month and delivery wording checked against what is true today', 'Confirm'],
    ['Delete and export', 'A user can export their records and have an account removed on request', 'Later'],
  ],
})
h2('The critical path, in order')
bullets([
  'Point the domain: add the CNAME and the verification record, wait for the certificate, then load https://www.petlyfe.co.za in a private window.',
  'Set the Supabase site URL to the custom domain and add both /app origins to the allowlist.',
  'Send one real sign-up and one real reset from the live domain to two different inboxes, on a phone and on a desktop.',
  'Check row-level security with two accounts, then delete the test accounts and their rows.',
  'Get the three policy pages signed off, with the company details and a support address on them.',
  'Only then announce, and watch the uptime check and the support inbox for the first 48 hours.',
])

// ---------------- 10. verification ----------------
h1('10. What was actually checked')
text(
  'Everything below was run against this build on 8 December 2026. Anything not listed here was not verified, and a launch plan should treat those as unknown rather than as working.',
)
table({
  head: ['Check', 'Result'],
  widths: [40, 60],
  rows: [
    ['Typecheck, build and deploy guard', 'Passed. TypeScript is clean, Vite built both entry points, and the deploy guard accepted the Worker and manifest'],
    ['Production deploy', 'Succeeded; the environment is published and reports the deployment of 15:20 UTC'],
    ['Production /', '200, homepage markup, cookie notice present, sign-in link points at /app'],
    ['Production /app', '200, app shell served for the extensionless route'],
    ['Preview routing', '/home and /home.html redirect to /; /cookies and /tracker answer 200'],
    ['Manifest', 'Served with start_url /app and an absolute related-app id per origin'],
    ['Cookie notice', 'Shown on a first visit, 410 by 63 pixels on a wide screen, hides and remembers the answer on accept'],
    ['Install handover', 'With a standalone display emulated, / hands over to /app and the app renders'],
    ['Auth handover', 'An access token arriving at / is forwarded to /app'],
  ],
})
callout(
  'Not tested, and it should be said plainly',
  'No live email was sent. No physical phone or tablet was used. No screen reader, keyboard-only pass, Lighthouse run or real-world performance measurement was done. The live database, its policies and the custom domain certificate were not exercised. There are no automated tests to fall back on.',
)

// ---------------- 11. risks ----------------
h1('11. Risks worth naming')
table({
  head: ['Risk', 'What happens', 'Mitigation'],
  widths: [24, 38, 38],
  rows: [
    ['Domain not pointed', 'petlyfe.co.za shows nothing while the platform address works; every printed link fails', 'Close the CNAME and verification records before any announcement'],
    ['Auth allowlist mismatch', 'New users confirm an account and land on an error or the wrong page', 'Set the site URL and both /app origins, then test from two inboxes'],
    ['Email lands in spam', 'No one completes sign-up and it looks like the app is broken', 'Authenticate the sender domain and send a test to Gmail, Outlook and a local provider'],
    ['A data boundary is wrong', 'One household could read another record; the worst kind of launch bug', 'Prove row-level security with two accounts before launch, and again after any schema change'],
    ['No automated tests', 'A future change breaks routing, sign-in or the offline shell with nothing to catch it', 'Add a smoke test for the five public paths and sign-in, run on every build'],
    ['Policies unsigned', 'Public statements about personal data without a named responsible party', 'Legal review with company details and a contact route before launch'],
    ['Stale installed app', 'An installed icon keeps an old build after a deploy', 'Confirm the network-first navigation and cache cleanup on a real phone'],
  ],
})

// ---------------- 12. runbook ----------------
h1('12. Runbook and open decisions')
h2('Shipping a change')
code([
  'npm run build                      # typecheck, build, deploy guard',
  'sites_deploy  environment=production  manifestPath=sites.deploy.json',
  '                                   # then inspect: published must be true',
])
h2('Rolling back')
bullets([
  'The fastest rollback is a redeploy of the previous commit with the same manifest; hosting keeps the deployment history.',
  'To take the site offline while you fix something, unpublish the environment. Code, data and the domain stay, and serving stops within about 30 seconds.',
  'A deployed build is not the same as a published one: an unpublished environment stays offline until it is published again.',
])
h2('Decisions still owed by you')
bullets([
  'Who owns DNS for petlyfe.co.za, and who can add the CNAME and verification record today.',
  'Which address support runs on, and who answers tracker questions during launch week.',
  'Whether the admin console ships at all, and if it does, behind what authentication.',
  'Whether the shop eventually takes payment, or stays a reservation and waitlist until the tracker lands.',
  'Whether to stay deliberately without analytics, or add a privacy-safe aggregate count.',
])
h2('One honest note on the checklist itself')
quote(
  'A checklist is only useful if its unchecked boxes are real. The four gate items in section 9 are the ones that can stop a launch; everything else is polish that can follow the first week of real users.',
)


// ---------------- footers ----------------
const range = doc.bufferedPageRange()
for (let i = range.start; i < range.start + range.count; i += 1) {
  doc.switchToPage(i)
  if (i === range.start) continue
  // The footer sits inside the bottom margin, so relax it or PDFKit starts a
  // new page for every footer it draws.
  doc.page.margins.bottom = 0
  const y = PAGE.h - 40
  doc.moveTo(M, y).lineTo(M + CONTENT, y).lineWidth(0.4).stroke(C.line)
  doc.font(fonts.body).fontSize(7.4).fillColor(C.muted)
  doc.text('PetLyfe — launch checklist · 8 December 2026', M, y + 7, { width: CONTENT / 2 })
  doc.text(`${i - range.start + 1} / ${range.count}`, M + CONTENT - 60, y + 7, { width: 60, align: 'right' })
}

doc.end()
console.log(`wrote ${OUT}`)
