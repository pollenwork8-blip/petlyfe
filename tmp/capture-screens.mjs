// Capture fresh app screens for the homepage mockups and the social screens.
// Run the dev server first: npm run dev, with LD_LIBRARY_PATH and FONTCONFIG_FILE set.
import { chromium } from 'playwright-core'
import { readFile, mkdir } from 'node:fs/promises'
import path from 'node:path'

const EXE =
  '/workspace/homes/819b6fb42ff5e7457369ad80/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell'
const BASE = 'http://localhost:3000/app'
const seed = JSON.parse(await readFile('tmp/demo/seed.json', 'utf8'))
const EMAIL = seed['pawtrack.session'].replace(/^"|"$/g, '')

function seededStore(theme) {
  const store = JSON.parse(seed.pawtrack1)
  for (const data of Object.values(store.data)) {
    data.acct.theme = theme
  }
  return JSON.stringify(store)
}

// The community cache uses the v2 key and shape. Build a demo timeline with the
// same stories as the seed estate groups, so Friends shows a real feed.
function communityCache() {
  const v1 = JSON.parse(seed['pawtrack.community.v1'])
  const posts = v1.forums.flatMap((forum) =>
    forum.posts.map((post) => ({
      ...post,
      id: forum.id + '-' + post.id,
      t: new Date(Date.parse(post.t) + 8 * 864e5).toISOString(),
    })),
  )
  return JSON.stringify({
    forums: [
      {
        id: 'petlyfe-timeline',
        name: 'Friends',
        estate: 'Everyone',
        address: '',
        created: '2026-10-01T08:00:00.000Z',
        createdBy: { email: '', name: 'PetLyfe' },
        members: [],
        posts,
      },
      ...v1.forums,
    ],
    userId: null,
    ready: true,
    blocked: [],
  })
}

async function newPage(opts = {}) {
  const { width = 390, height = 844, scale = 1, dark = false, waitlist = true } = opts
  const browser = await chromium.launch({ executablePath: EXE })
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: scale,
    colorScheme: dark ? 'dark' : 'light',
    reducedMotion: 'reduce',
    locale: 'en-ZA',
  })
  const stored = {
    ...seed,
    pawtrack1: seededStore(dark ? 'dark' : 'light'),
    'pawtrack.community.v2': communityCache(),
    'pawtrack.waitlist': JSON.stringify([{ email: EMAIL, colour: 'Lime' }]),
    // Keep the reminder prompt out of the demo captures.
    'petlyfe.push.promptOff': '1',
  }
  for (const [key, value] of Object.entries(stored)) {
    if (key === 'pawtrack.waitlist' && !waitlist) continue
    await context.addInitScript(
      ([k, v]) => {
        try {
          window.localStorage.setItem(k, v)
        } catch {}
      },
      [key, value],
    )
  }
  // Keep the public database out of the demo captures and use the seeded
  // demo timeline instead.
  await context.route('**/*', (route) => {
    const url = route.request().url()
    if (url.includes('supabase.co')) return route.abort()
    return route.continue()
  })
  const page = await context.newPage()
  return { browser, context, page }
}

async function open(page, tab) {
  await page.goto(`${BASE}?tab=${tab}`, { waitUntil: 'networkidle' })
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(350)
}

async function shot(page, file) {
  await page.screenshot({ path: file })
}

const outDir = process.argv[2] || 'tmp/new-shots'
const only = process.argv[3] || 'all'
await mkdir(outDir, { recursive: true })

const tabs = [
  ['activity', 'activity'],
  ['vax', 'vax'],
  ['budget', 'budget'],
  ['profile', 'profile'],
  ['wallet', 'wallet'],
  ['files', 'files'],
  ['market', 'market'],
  ['neighbourhood', 'neighbourhood'],
  ['shop', 'shop'],
]

if (only === 'all' || only === 'social') {
  for (const [tab, name] of tabs) {
    const { browser, page } = await newPage({
      waitlist: !(name === 'shop'),
    })
    await open(page, tab)
    if (name === 'neighbourhood') {
      await page.getByRole('button', { name: 'Groups', exact: true }).click()
      await page.waitForTimeout(300)
    }
    if (name === 'shop') {
      await page.evaluate(() => window.scrollTo(0, 0))
      await page.waitForTimeout(100)
    }
    await shot(page, path.join(outDir, `${name}.png`))
    console.log('shot', name)
    await browser.close()
  }

  // Waitlist form and joined confirmation.
  for (const [waitlist, name, scroll] of [
    [false, 'shop-waitlist', 330],
    [true, 'shop-joined', 330],
  ]) {
    const { browser, page } = await newPage({ waitlist })
    await open(page, 'shop')
    await page.evaluate((y) => window.scrollTo(0, y), scroll)
    await page.waitForTimeout(200)
    await shot(page, path.join(outDir, `${name}.png`))
    console.log('shot', name)
    await browser.close()
  }

  // Safety (lost-pet alert) opens from the pet profile.
  {
    const { browser, page } = await newPage()
    await open(page, 'profile')
    await page.getByRole('button', { name: /Lost-pet alert/i }).click()
    await page.waitForTimeout(400)
    await page.evaluate(() => window.scrollTo(0, 0))
    await page.waitForTimeout(150)
    await shot(page, path.join(outDir, 'safety.png'))
    console.log('shot safety')
    await browser.close()
  }
}

if (only === 'all' || only === 'home') {
  for (const dark of [false, true]) {
    for (const [tab, name] of [
      ['activity', 'activity'],
      ['vax', 'vaccines'],
      ['budget', 'budget'],
      ['profile', 'profile'],
      ['neighbourhood', 'friends'],
      ['market', 'market'],
      ['shop', 'shop'],
    ]) {
      const { browser, page } = await newPage({ width: 390, height: 798, scale: 2, dark })
      await open(page, tab)
      if (tab === 'neighbourhood') {
        await page.getByRole('button', { name: 'Groups', exact: true }).click()
        await page.waitForTimeout(300)
      }
      await page.evaluate(() => window.scrollTo(0, 0))
      await page.waitForTimeout(100)
      await shot(page, path.join(outDir, `app-${name}${dark ? '-dark' : ''}.png`))
      console.log('shot home', name, dark ? 'dark' : 'light')
      await browser.close()
    }
  }
}
