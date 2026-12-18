// Shared layout helpers for the PetLyfe blog build (tmp-only generator).
export const SITE = 'https://www.petlyfe.co.za'
export const TODAY = '2026-12-17'

export function stripTags(html) {
  return html
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&nbsp;/g, ' ')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim()
}

export function readTime(post) {
  const text = stripTags(post.body) + ' ' + (post.faq || []).map((f) => f[0] + ' ' + f[1]).join(' ')
  return Math.max(5, Math.round(text.split(/\s+/).length / 190))
}

const FONTS =
  '<link rel="preconnect" href="https://fonts.googleapis.com">\n' +
  '  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n' +
  '  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,400..800&family=Manrope:wght@400;500;600;700;800&display=swap">\n' +
  '  <link rel="stylesheet" href="/blog.css">\n' +
  '  <script src="/store-links.js"></script>'

export const ICONS =
  '<link rel="icon" href="/icons/petlyfe-icon-32.png" sizes="32x32" type="image/png">\n' +
  '  <link rel="apple-touch-icon" href="/icons/petlyfe-icon-180.png">'

export function topBar({ current = [] } = {}) {
  const cur = (href) => (current.includes(href) ? ' aria-current="page"' : '')
  return `  <header class="top">
    <div class="wrap">
      <a class="brand" href="/" aria-label="PetLyfe home">
        <img class="lt" src="/brand/petlyfe-light.svg" alt="PetLyfe" width="148" height="27">
        <img class="dk" src="/brand/petlyfe-dark.svg" alt="" aria-hidden="true" width="148" height="27">
      </a>
      <nav class="top-nav" aria-label="Site">
        <a href="/blog"${cur('/blog')}>Blog</a>
        <a href="/#faq"${cur('/#faq')}>FAQ</a>
        <a href="/tracker"${cur('/tracker')}>Tracker</a>
        <a class="top-cta" href="/app" data-install>Download app</a>
      </nav>
    </div>
  </header>`
}

export function pageFoot() {
  return `  <footer class="page-foot">
    <div class="wrap">
      <p>© 2026 PetLyfe Group (Pty) Ltd (Reg. No. 2026/966363/07). PetLyfe is a trading name of PetLyfe Group (Pty) Ltd.</p>
      <nav aria-label="Footer">
        <a href="/">Home</a>
        <a href="/blog">Blog</a>
        <a href="/#faq">FAQ</a>
        <a href="/tracker">Tracker</a>
        <a href="/tools/lost-pet-poster">Lost-pet poster</a>
        <a href="/about">About</a>
        <a href="/app" data-install>Get the app</a>
        <a href="/privacy">Privacy</a>
        <a href="/terms">Terms</a>
        <a href="/cookies">Cookies</a>
        <a href="mailto:care@petlyfe.co.za">Contact</a>
      </nav>
    </div>
  </footer>`
}

function faqSchema(faq) {
  return {
    '@type': 'FAQPage',
    '@id': '',
    mainEntity: faq.map(([q, a]) => ({
      '@type': 'Question',
      name: q,
      acceptedAnswer: { '@type': 'Answer', text: a },
    })),
  }
}

export function postPage(post, registry) {
  const url = `${SITE}/blog/${post.slug}`
  const og = `${SITE}/blog/og/${post.slug}.jpg`
  const rt = readTime(post)
  const faqLd = faqSchema(post.faq)
  faqLd['@id'] = `${url}#faq`

  const graph = [
    {
      '@type': 'BlogPosting',
      headline: post.h1,
      description: post.description,
      datePublished: post.datePublished ?? TODAY,
      dateModified: post.dateModified ?? TODAY,
      inLanguage: 'en-ZA',
      mainEntityOfPage: { '@type': 'WebPage', '@id': url },
      author: { '@type': 'Organization', name: 'PetLyfe', url: `${SITE}/` },
      publisher: {
        '@type': 'Organization',
        name: 'PetLyfe Group (Pty) Ltd',
        url: `${SITE}/`,
        logo: { '@type': 'ImageObject', url: `${SITE}/icons/petlyfe-icon-180.png` },
      },
      image: og,
      articleSection: post.tag,
      keywords: post.keywords,
    },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'PetLyfe', item: `${SITE}/` },
        { '@type': 'ListItem', position: 2, name: 'Blog', item: `${SITE}/blog` },
        { '@type': 'ListItem', position: 3, name: post.crumb ?? post.h1, item: url },
      ],
    },
    faqLd,
  ]

  const faqHtml = post.faq
    .map(
      ([q, a]) => `          <details>
            <summary>${q}</summary>
            <p>${a}</p>
          </details>`,
    )
    .join('\n')

  const relatedHtml = post.related
    .map((slug) => {
      const r = registry[slug]
      if (!r) throw new Error(`Unknown related slug: ${slug}`)
      return `          <article class="post-card">
            <span class="tag">${r.tag}</span>
            <h3><a href="/blog/${slug}">${r.h1}</a></h3>
            <p>${r.card}</p>
            <p class="post-meta"><span>${r.readTime} min read</span><span class="post-more" aria-hidden="true">Read the article →</span></p>
          </article>`
    })
    .join('\n')

  return `<!DOCTYPE html>
<html lang="en-ZA">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>${post.metaTitle}</title>
  <meta name="description" content="${post.description}">
  <link rel="canonical" href="${url}">
  <meta name="theme-color" content="#FBF4E4" media="(prefers-color-scheme: light)">
  <meta name="theme-color" content="#12140F" media="(prefers-color-scheme: dark)">
  <meta property="og:type" content="article">
  <meta property="og:site_name" content="PetLyfe">
  <meta property="og:locale" content="en_ZA">
  <meta property="og:title" content="${post.h1}">
  <meta property="og:description" content="${post.description}">
  <meta property="og:url" content="${url}">
  <meta property="og:image" content="${og}">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="${post.h1}">
  <meta property="article:published_time" content="${post.datePublished ?? TODAY}">
  <meta property="article:modified_time" content="${post.dateModified ?? TODAY}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:image" content="${og}">
  ${ICONS}
  ${FONTS}
  <script type="application/ld+json">
${JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }, null, 2).replace(/\n/g, '\n  ')}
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
            <a href="/blog">Blog</a><span aria-hidden="true">/</span>
            <span aria-current="page">${post.tag}</span>
          </nav>
          <span class="kicker">${post.kicker ?? post.tag}</span>
          <h1>${post.h1}</h1>
          <p class="article-meta"><span>Published 17 December 2026</span><span>${rt} min read</span><span>By the PetLyfe team</span></p>
          <p class="article-lede">${post.lede}</p>
        </div>
      </header>

      <div class="article-wrap article-body">
${post.body.trim()}

        <h2>Common questions</h2>
        <div class="faq-list">
${faqHtml}
        </div>

        <p class="article-note">${post.note} <a href="/about">How we write our guides</a>.</p>
      </div>
    </article>

    <div class="article-wrap">
      <div class="cta-band">
        <div>
          <h2>${post.cta.h2}</h2>
          <p>${post.cta.p}</p>
        </div>
        <div class="actions">
          <a class="btn btn-primary" href="/app" data-install>Download the app</a>
          <a class="btn btn-ghost" href="${post.cta.ghost.href}">${post.cta.ghost.label}</a>
        </div>
      </div>
    </div>

    <section class="related">
      <div class="wrap">
        <div class="related-head">
          <h2>Read next</h2>
          <a href="/blog">All articles →</a>
        </div>
        <div class="post-grid">
${relatedHtml}
        </div>
      </div>
    </section>
  </main>

${pageFoot()}
</body>
</html>
`
}
