import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import manifest from './webmanifest.json'

const MANIFEST_PATH = '/manifest.webmanifest'
// The project has no @types/node: declare the one Node global this config reads.
declare const process: { env: Record<string, string | undefined> }

// Chrome's desktop getInstalledRelatedApps() only matches a related app whose
// `id` parses as an absolute URL equal to the installed app's manifest id; a
// relative id is silently skipped. The manifest cannot know its origin, so the
// id is filled in per request in dev/preview and at build time from APP_ORIGIN.
// Without an origin the entry keeps its `url`, which is all Android needs, and
// the homepage falls back to its install instructions.
function manifestOrigin(): Plugin {
  // Builds default to the live site, so the manifest always carries its full
  // app id even when APP_ORIGIN is not set in the build environment.
  const buildOrigin = (process.env.APP_ORIGIN || 'https://www.petlyfe.co.za').replace(/\/+$/, '')

  const render = (origin: string) =>
    `${JSON.stringify(
      {
        ...manifest,
        related_applications: (manifest.related_applications ?? []).map((app) =>
          app.platform === 'webapp' && origin ? { ...app, id: `${origin}/` } : app,
        ),
      },
      null,
      2,
    )}\n`

  const serve = (req: unknown, res: unknown, next: () => void) => {
    const request = req as {
      method?: string
      url?: string
      headers: Record<string, string | string[] | undefined>
    }
    const response = res as {
      setHeader(name: string, value: string): void
      end(body?: string): void
    }
    const host = request.headers.host
    if ((request.url ?? '').split('?')[0] !== MANIFEST_PATH || typeof host !== 'string') {
      return next()
    }
    const forwarded = String(request.headers['x-forwarded-proto'] ?? '')
      .split(',')[0]
      .trim()
    const loopback = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host)
    response.setHeader('Content-Type', 'application/manifest+json')
    response.setHeader('Cache-Control', 'no-store')
    const body = render(`${forwarded || (loopback ? 'http' : 'https')}://${host}`)
    response.end(request.method === 'HEAD' ? undefined : body)
  }

  return {
    name: 'petlyfe-manifest-origin',
    configureServer(server) {
      server.middlewares.use(serve)
    },
    configurePreviewServer(server) {
      server.middlewares.use(serve)
    },
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'manifest.webmanifest',
        source: render(buildOrigin),
      })
    },
  }
}

// The site root is the public homepage (index.html), which redirects to the
// launch page at /launch; the app is built from app.html and served at /app,
// and the tracker page is at /tracker. Vercel serves them without the .html
// suffix (cleanUrls), so the dev and preview servers map them here and a link
// behaves the same locally as when deployed.
const CLEAN_URLS: Record<string, string> = {
  '/launch': '/launch.html',
  '/app': '/app.html',
  '/tracker': '/tracker.html',
  '/blog': '/blog.html',
  '/blog/pet-vaccination-schedule-south-africa': '/blog/pet-vaccination-schedule-south-africa.html',
  '/blog/lost-pet-south-africa-first-24-hours': '/blog/lost-pet-south-africa-first-24-hours.html',
  '/blog/pet-microchip-south-africa': '/blog/pet-microchip-south-africa.html',
  '/blog/new-puppy-checklist-south-africa': '/blog/new-puppy-checklist-south-africa.html',
  '/blog/deworming-flea-tick-schedule-south-africa': '/blog/deworming-flea-tick-schedule-south-africa.html',
  '/blog/dog-licence-south-africa': '/blog/dog-licence-south-africa.html',
  '/blog/moving-house-with-pets-south-africa': '/blog/moving-house-with-pets-south-africa.html',
  '/blog/when-your-pet-dies-south-africa': '/blog/when-your-pet-dies-south-africa.html',
  '/about': '/about.html',
  '/tools/lost-pet-poster': '/tools/lost-pet-poster.html',
}

function cleanUrls(): Plugin {
  const serve = (req: unknown, _res: unknown, next: () => void) => {
    const request = req as { url?: string }
    const [path, query] = (request.url ?? '').split('?')
    const file = CLEAN_URLS[(path ?? '').replace(/\/+$/, '')]
    if (file) request.url = `${file}${query ? `?${query}` : ''}`
    next()
  }

  return {
    name: 'petlyfe-app-route',
    configureServer(server) {
      server.middlewares.use(serve)
    },
    configurePreviewServer(server) {
      server.middlewares.use(serve)
    },
  }
}

// The admin console is part of the site: Market enquiries are read there, so
// /admin ships with every build. The page is noindex and its enquiry list needs
// ADMIN_KEY; the review queue it shows comes from the browser that opens it.
export default defineConfig(() => {
  const input: Record<string, string> = {
    home: 'index.html',
    app: 'app.html',
    admin: 'admin.html',
  }

  return {
    plugins: [react(), manifestOrigin(), cleanUrls()],
    server: { host: '0.0.0.0', port: 3000, strictPort: true },
    build: { rollupOptions: { input } },
  }
})
