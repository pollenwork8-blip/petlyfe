// Builds the PetLyfe blog pages, the About page and the sitemap (tmp-only tool).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { SITE, TODAY, stripTags, readTime, postPage, topBar, pageFoot, ICONS } from './blog-lib.mjs'
import dogLicence from './blog-content/dog-licence.mjs'
import deworming from './blog-content/deworming.mjs'
import movingHouse from './blog-content/moving-house.mjs'
import petDies from './blog-content/pet-dies.mjs'
import newPuppy from './blog-content/new-puppy.mjs'

const ROOT = '/workspace/chats/819b6fb42ff5e7457369ad80'
const BLOG_DIR = `${ROOT}/public/blog`
mkdirSync(BLOG_DIR, { recursive: true })

const newPosts = [dogLicence, deworming, movingHouse, petDies, newPuppy]
const existing = {
  'pet-vaccination-schedule-south-africa': {
    tag: 'Vaccinations',
    h1: 'Pet vaccination schedule in South Africa: what to keep on file',
    card: 'How the puppy and kitten jab schedules usually work here, the rabies rule, and the records to keep for the vet.',
    readTime: 9,
    related: ['new-puppy-checklist-south-africa', 'deworming-flea-tick-schedule-south-africa'],
    insertBeforeFaq:
      '        <p>Getting a puppy? Our <a href="/blog/new-puppy-checklist-south-africa">new puppy checklist</a> covers the first vet visit, and our <a href="/blog/deworming-flea-tick-schedule-south-africa">deworming and flea schedule</a> shows when the worm doses fit in.</p>\n\n',
  },
  'lost-pet-south-africa-first-24-hours': {
    tag: 'Lost pets',
    h1: 'Lost pet in South Africa: what to do in the first 24 hours',
    card: 'A clear, in-order plan for a missing dog or cat: the microchip registry, every vet and SPCA, posters that work, and the scams to avoid.',
    readTime: 8,
    related: ['pet-microchip-south-africa', 'moving-house-with-pets-south-africa'],
    bodyLink: {
      find: 'your phone number are already on its record. Use the app’s <a href="/#product">lost-pet poster</a> to make one that is ready to print or share, and use the lost-pet alert to send a message on WhatsApp.</p>',
      replace:
        'your phone number are already on its record. Use the app’s <a href="/#product">lost-pet poster</a> to make one that is ready to print or share, and use the lost-pet alert to send a message on WhatsApp. No app yet? Use our free <a href="/tools/lost-pet-poster">lost-pet poster maker</a> in your browser.</p>',
    },
  },
  'pet-microchip-south-africa': {
    tag: 'Microchips',
    h1: 'Pet microchip in South Africa: how it works, and what to check today',
    card: 'What the chip does (and does not do), how it is implanted and registered, and the one thing that decides if it brings your pet home.',
    readTime: 8,
    related: ['lost-pet-south-africa-first-24-hours', 'new-puppy-checklist-south-africa'],
    bodyLink: {
      find: '<li><strong>Update the registry</strong> when you move house, change your phone number or change your email.</li>',
      replace:
        '<li><strong>Update the registry</strong> when you move house, change your phone number or change your email. Our guide to <a href="/blog/moving-house-with-pets-south-africa">moving house with pets</a> has a checklist.</li>',
    },
  },
}

const ORDER = [
  'pet-vaccination-schedule-south-africa',
  'lost-pet-south-africa-first-24-hours',
  'pet-microchip-south-africa',
  'new-puppy-checklist-south-africa',
  'deworming-flea-tick-schedule-south-africa',
  'dog-licence-south-africa',
  'moving-house-with-pets-south-africa',
  'when-your-pet-dies-south-africa',
]

const registry = {}
for (const [slug, m] of Object.entries(existing)) registry[slug] = m
for (const p of newPosts) {
  registry[p.slug] = {
    tag: p.tag,
    h1: p.h1,
    card: p.card,
    readTime: readTime(p),
    description: p.description,
    slug: p.slug,
  }
}
for (const slug of ORDER) if (!registry[slug]) throw new Error(`Missing from registry: ${slug}`)

function decodeEntities(text) {
  return text
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&amp;/g, '&')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
}

function plain(html) {
  return decodeEntities(stripTags(html))
}

function relatedCards(slugs) {
  return slugs
    .map((slug) => {
      const r = registry[slug]
      return `          <article class="post-card">
            <span class="tag">${r.tag}</span>
            <h3><a href="/blog/${slug}">${r.h1}</a></h3>
            <p>${r.card}</p>
            <p class="post-meta"><span>${r.readTime} min read</span><span class="post-more" aria-hidden="true">Read the article →</span></p>
          </article>`
    })
    .join('\n')
}

// ---------- 1. new articles ----------
for (const p of newPosts) {
  writeFileSync(`${BLOG_DIR}/${p.slug}.html`, postPage(p, registry))
  console.log('wrote', p.slug, readTime(p), 'min')
}

// ---------- 2. patch the three original articles ----------
for (const [slug, m] of Object.entries(existing)) {
  const file = `${BLOG_DIR}/${slug}.html`
  let html = readFileSync(file, 'utf8')
  const need = (cond, label) => {
    if (!cond) throw new Error(`${slug}: ${label}`)
  }

  // FAQ questions + answers, read from the visible FAQ block so schema and page match.
  const faqBlock = html.match(/<div class="faq-list">([\s\S]*?)<\/div>/)
  need(faqBlock, 'faq block not found')
  const faq = []
  const re = /<summary>([\s\S]*?)<\/summary>\s*<p>([\s\S]*?)<\/p>/g
  let hit
  while ((hit = re.exec(faqBlock[1]))) faq.push([plain(hit[1]), plain(hit[2])])
  need(faq.length === 5, `expected 5 FAQs, got ${faq.length}`)

  // OG + Twitter images and article times.
  const og = `${SITE}/blog/og/${slug}.jpg`
  need(html.includes('<meta property="og:image" content="https://www.petlyfe.co.za/home/hero-poster.webp">'), 'og:image not found')
  html = html.replace(
    '  <meta property="og:image" content="https://www.petlyfe.co.za/home/hero-poster.webp">\n  <meta name="twitter:card" content="summary_large_image">',
    `  <meta property="og:image" content="${og}">\n  <meta property="og:image:width" content="1200">\n  <meta property="og:image:height" content="630">\n  <meta property="og:image:alt" content="${m.h1}">\n  <meta property="article:published_time" content="2026-12-17">\n  <meta property="article:modified_time" content="${TODAY}">\n  <meta name="twitter:card" content="summary_large_image">\n  <meta name="twitter:image" content="${og}">`,
  )

  // JSON-LD: refresh dateModified, schema image, and append FAQPage.
  const ldMatch = html.match(/<script type="application\/ld\+json">\n([\s\S]*?)\n  <\/script>/)
  need(ldMatch, 'json-ld not found')
  const ld = JSON.parse(ldMatch[1])
  const graph = ld['@graph']
  const posting = graph.find((n) => n['@type'] === 'BlogPosting')
  need(posting, 'BlogPosting not found')
  posting.dateModified = TODAY
  posting.image = og
  graph.push({
    '@type': 'FAQPage',
    '@id': `${SITE}/blog/${slug}#faq`,
    mainEntity: faq.map(([q, a]) => ({
      '@type': 'Question',
      name: q,
      acceptedAnswer: { '@type': 'Answer', text: a },
    })),
  })
  html = html.replace(ldMatch[0], `<script type="application/ld+json">\n${JSON.stringify(ld, null, 2)}\n  </script>`)

  // Footer: About + lost-pet poster links.
  need(html.includes('        <a href="/tracker">Tracker</a>\n        <a href="/app" data-install>Get the app</a>'), 'footer links not found')
  html = html.replace(
    '        <a href="/tracker">Tracker</a>\n        <a href="/app" data-install>Get the app</a>',
    '        <a href="/tracker">Tracker</a>\n        <a href="/tools/lost-pet-poster">Lost-pet poster</a>\n        <a href="/about">About</a>\n        <a href="/app" data-install>Get the app</a>',
  )

  // Related cards.
  const relRe = /(<section class="related">[\s\S]*?<div class="post-grid">\n)([\s\S]*?)(\n        <\/div>)/ 
  need(relRe.test(html), 'related grid not found')
  html = html.replace(relRe, `$1${relatedCards(m.related)}$3`)

  // Article note: link to how we write guides.
  html = html.replace('</p>\n      </div>\n    </article>', ' <a href="/about">How we write our guides</a>.</p>\n      </div>\n    </article>')

  // Body links.
  if (m.insertBeforeFaq) {
    need(html.includes('        <h2>Common questions</h2>'), 'faq heading not found')
    html = html.replace('        <h2>Common questions</h2>', `${m.insertBeforeFaq}        <h2>Common questions</h2>`)
  }
  if (m.bodyLink) {
    need(html.includes(m.bodyLink.find), 'body link anchor not found')
    html = html.replace(m.bodyLink.find, m.bodyLink.replace)
  }

  writeFileSync(file, html)
  console.log('patched', slug, '| FAQs:', faq.length, '| words:', plain(html).split(/\s+/).length)
}

// ---------- 3. blog index ----------
const indexUrl = `${SITE}/blog`
const indexOg = `${SITE}/blog/og/blog.jpg`
const indexDesc =
  'Practical guides for South African pet owners: vaccination and deworming schedules, microchips, lost-pet steps, dog licences, moving with pets and pet loss.'

const cards = ORDER.map((slug) => {
  const r = registry[slug]
  return `          <article class="post-card">
            <span class="tag">${r.tag}</span>
            <h2><a href="/blog/${slug}">${r.h1}</a></h2>
            <p>${r.card}</p>
            <p class="post-meta"><span>17 December 2026</span><span>${r.readTime} min read</span><span class="post-more" aria-hidden="true">Read the article →</span></p>
          </article>`
}).join('\n')

const indexLd = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'Blog',
      '@id': `${indexUrl}#blog`,
      name: 'The PetLyfe blog',
      description: indexDesc,
      url: indexUrl,
      inLanguage: 'en-ZA',
      publisher: {
        '@type': 'Organization',
        name: 'PetLyfe Group (Pty) Ltd',
        url: `${SITE}/`,
        logo: { '@type': 'ImageObject', url: `${SITE}/icons/petlyfe-icon-180.png` },
      },
      blogPost: ORDER.map((slug) => ({
        '@type': 'BlogPosting',
        headline: registry[slug].h1,
        url: `${SITE}/blog/${slug}`,
        datePublished: '2026-12-17',
        dateModified: TODAY,
        image: `${SITE}/blog/og/${slug}.jpg`,
        description: registry[slug].card,
      })),
    },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'PetLyfe', item: `${SITE}/` },
        { '@type': 'ListItem', position: 2, name: 'Blog', item: indexUrl },
      ],
    },
  ],
}

const indexHtml = `<!DOCTYPE html>
<html lang="en-ZA">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>Pet Care Blog for South African Pet Owners | PetLyfe</title>
  <meta name="description" content="${indexDesc}">
  <link rel="canonical" href="${indexUrl}">
  <meta name="theme-color" content="#FBF4E4" media="(prefers-color-scheme: light)">
  <meta name="theme-color" content="#12140F" media="(prefers-color-scheme: dark)">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="PetLyfe">
  <meta property="og:locale" content="en_ZA">
  <meta property="og:title" content="Pet Care Blog for South African Pet Owners | PetLyfe">
  <meta property="og:description" content="${indexDesc}">
  <meta property="og:url" content="${indexUrl}">
  <meta property="og:image" content="${indexOg}">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="The PetLyfe blog: pet care guides for South African pet owners">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:image" content="${indexOg}">
  ${ICONS}
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,400..800&family=Manrope:wght@400;500;600;700;800&display=swap">
  <link rel="stylesheet" href="/blog.css">
  <script src="/store-links.js"></script>
  <script type="application/ld+json">
${JSON.stringify(indexLd, null, 2)}
  </script>
</head>
<body>
${topBar({ current: ['/blog'] })}

  <main>
    <section class="blog-hero">
      <div class="wrap">
        <span class="kicker">The PetLyfe blog</span>
        <h1>Pet care guides for South African pet owners.</h1>
        <p class="lede">Clear, practical guides on vaccinations, microchips, lost pets, rules and everyday life with your pet in South Africa.</p>
      </div>
    </section>

    <section class="posts">
      <div class="wrap">
        <div class="post-grid">
${cards}
        </div>

        <div class="cta-band">
          <div>
            <h2>Every record your pet needs, on one phone.</h2>
            <p>Vaccinations, vet files, ID card and lost-pet poster in one app. Free to start and works offline.</p>
          </div>
          <div class="actions">
            <a class="btn btn-primary" href="/app" data-install>Download the app</a>
            <a class="btn btn-ghost" href="/tracker">See the tracker</a>
          </div>
        </div>
      </div>
    </section>
  </main>

${pageFoot()}
</body>
</html>
`
writeFileSync(`${ROOT}/public/blog.html`, indexHtml)
console.log('wrote blog index with', ORDER.length, 'posts')

// ---------- 4. about page ----------
const aboutUrl = `${SITE}/about`
const aboutDesc =
  'Who makes PetLyfe, how we write our pet care guides, and how to reach us. PetLyfe is built by PetLyfe Group (Pty) Ltd in Gauteng, South Africa.'
const aboutLd = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'AboutPage',
      '@id': `${aboutUrl}#page`,
      url: aboutUrl,
      name: 'About PetLyfe',
      description: aboutDesc,
      inLanguage: 'en-ZA',
      isPartOf: { '@type': 'WebSite', name: 'PetLyfe', url: `${SITE}/` },
      mainEntity: { '@id': `${SITE}/#org` },
    },
    {
      '@type': 'Organization',
      '@id': `${SITE}/#org`,
      name: 'PetLyfe Group (Pty) Ltd',
      alternateName: 'PetLyfe',
      url: `${SITE}/`,
      logo: `${SITE}/icons/petlyfe-icon-180.png`,
      email: 'care@petlyfe.co.za',
      address: { '@type': 'PostalAddress', addressRegion: 'Gauteng', addressCountry: 'ZA' },
      contactPoint: {
        '@type': 'ContactPoint',
        contactType: 'customer care',
        email: 'care@petlyfe.co.za',
        areaServed: 'ZA',
        availableLanguage: 'en',
      },
    },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'PetLyfe', item: `${SITE}/` },
        { '@type': 'ListItem', position: 2, name: 'About', item: aboutUrl },
      ],
    },
  ],
}

const aboutHtml = `<!DOCTYPE html>
<html lang="en-ZA">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>About PetLyfe: Who We Are and How We Write Guides | PetLyfe</title>
  <meta name="description" content="${aboutDesc}">
  <link rel="canonical" href="${aboutUrl}">
  <meta name="theme-color" content="#FBF4E4" media="(prefers-color-scheme: light)">
  <meta name="theme-color" content="#12140F" media="(prefers-color-scheme: dark)">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="PetLyfe">
  <meta property="og:locale" content="en_ZA">
  <meta property="og:title" content="About PetLyfe">
  <meta property="og:description" content="${aboutDesc}">
  <meta property="og:url" content="${aboutUrl}">
  <meta property="og:image" content="${SITE}/blog/og/about.jpg">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="About PetLyfe">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:image" content="${SITE}/blog/og/about.jpg">
  ${ICONS}
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,400..800&family=Manrope:wght@400;500;600;700;800&display=swap">
  <link rel="stylesheet" href="/blog.css">
  <script src="/store-links.js"></script>
  <script type="application/ld+json">
${JSON.stringify(aboutLd, null, 2)}
  </script>
</head>
<body>
${topBar()}

  <main>
    <article>
      <header class="article-head">
        <div class="article-wrap">
          <nav class="crumbs" aria-label="Breadcrumb">
            <a href="/">PetLyfe</a><span aria-hidden="true">/</span>
            <span aria-current="page">About</span>
          </nav>
          <span class="kicker">About PetLyfe</span>
          <h1>Pet care records for South African pet owners.</h1>
          <p class="article-lede">PetLyfe keeps your pet’s records, ID card and lost-pet poster in one app that works offline. Here is who we are and how we write our guides.</p>
        </div>
      </header>

      <div class="article-wrap article-body">
        <h2>What PetLyfe is</h2>
        <p>PetLyfe is a South African pet app and, from March, a 4G GPS tracker. The app keeps vaccinations, deworming dates, vet visits, files and photos for each pet in one place. It works offline and prints an ID card and a lost-pet poster. Free to start. PetLyfe Care is an optional paid plan for cloud saving and email reminders. The 4G GPS tracker is a separate paid product with a subscription, and its price is not confirmed yet.</p>

        <h2>Who we are</h2>
        <p>PetLyfe is built and run by PetLyfe Group (Pty) Ltd, a company registered in South Africa.</p>
        <div class="table-wrap">
          <table>
            <tbody>
              <tr><td><strong>Registered name</strong></td><td>PetLyfe Group (Pty) Ltd</td></tr>
              <tr><td><strong>Registration number</strong></td><td>2026/966363/07</td></tr>
              <tr><td><strong>Where we work</strong></td><td>Gauteng, South Africa</td></tr>
              <tr><td><strong>Email</strong></td><td><a href="mailto:care@petlyfe.co.za">care@petlyfe.co.za</a></td></tr>
            </tbody>
          </table>
        </div>

        <h2>How we write our guides</h2>
        <p>The <a href="/blog">PetLyfe blog</a> gives practical answers for South African pet owners. We check each guide against South African sources: veterinary associations and practices, SPCAs, the Agricultural Research Council, government departments and municipal by-laws. Each article links to those sources.</p>
        <p>Some advice depends on your pet, your vet or your municipality. Where it does, we say so and tell you who to ask. Our guides are general information, not veterinary or legal advice.</p>
        <p>We do not claim that a vet or a lawyer has reviewed an article unless the article says so. If we get a named reviewer, we will say who they are and what they checked.</p>

        <h2>Corrections and updates</h2>
        <p>Each article shows the date it was published and the date it was last updated. When we change an article, we update that date. If you find a mistake, email <a href="mailto:care@petlyfe.co.za">care@petlyfe.co.za</a> with the page address. We will check it and fix it.</p>

        <h2>Your data</h2>
        <p>Without PetLyfe Care, your pet’s records stay in your browser so the app works offline. With Care, they also save to your account. We do not run analytics, advertising pixels or tracking cookies. Read the <a href="/privacy">privacy policy</a> and <a href="/cookies">cookies and storage</a> page for the full detail.</p>

        <h2>Get in touch</h2>
        <p>Questions, corrections or press: email <a href="mailto:care@petlyfe.co.za">care@petlyfe.co.za</a>. We answer as soon as we can.</p>
      </div>
    </article>

    <div class="article-wrap">
      <div class="cta-band">
        <div>
          <h2>Keep every record in one place.</h2>
          <p>Vaccinations, vet files, ID card and lost-pet poster in one app. Free to start, works offline.</p>
        </div>
        <div class="actions">
          <a class="btn btn-primary" href="/app" data-install>Download the app</a>
          <a class="btn btn-ghost" href="/blog">Read the blog</a>
        </div>
      </div>
    </div>
  </main>

${pageFoot()}
</body>
</html>
`
writeFileSync(`${ROOT}/public/about.html`, aboutHtml)
console.log('wrote about page')

// ---------- 5. sitemap ----------
const urls = [
  ['/', TODAY],
  ['/tracker', TODAY],
  ['/blog', TODAY],
  ...ORDER.map((slug) => [`/blog/${slug}`, TODAY]),
  ['/about', TODAY],
  ['/tools/lost-pet-poster', TODAY],
  ['/privacy', '2026-12-07'],
  ['/terms', '2026-12-07'],
  ['/cookies', '2026-12-07'],
]
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls
  .map(
    ([path, mod]) => `  <url>
    <loc>${SITE}${path === '/' ? '/' : path}</loc>
    <lastmod>${mod}</lastmod>
  </url>`,
  )
  .join('\n')}
</urlset>
`
writeFileSync(`${ROOT}/public/sitemap.xml`, sitemap)
console.log('wrote sitemap with', urls.length, 'urls')
