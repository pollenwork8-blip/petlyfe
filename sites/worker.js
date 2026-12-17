// The web app manifest needs an absolute related-app id: Chrome's desktop
// getInstalledRelatedApps() silently skips a relative one, and a static asset
// cannot know which host it was deployed on. The request origin is the origin
// the installed app belongs to, so preview, production and custom domains each
// get their own correct id. Everything else is served straight from the assets.
export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    const isPage = request.method === 'GET' || request.method === 'HEAD'

    // The old /home address lands on the open homepage. The root and its file
    // are served directly, so the main site opens at launch.
    if (isPage && (url.pathname === '/home' || url.pathname === '/home.html')) {
      return Response.redirect(new URL('/' + url.search, url).toString(), 307)
    }

    // The app is built as app.html and answers at /app, the address every
    // download button on the site uses. Assets have no extensionless fallback
    // to it, so the mapping is done here.
    if (isPage && (url.pathname === '/app' || url.pathname === '/app/')) {
      const app = await env.ASSETS.fetch(new URL('/app.html', url))
      if (app.ok) return app
    }

    // Blog, About and tool pages are plain HTML files; map the clean
    // addresses to the .html files the same way cleanUrls does on Vercel.
    if (isPage && (url.pathname === '/blog' || url.pathname === '/blog/')) {
      const blog = await env.ASSETS.fetch(new URL('/blog.html', url))
      if (blog.ok) return blog
    }
    const isHtmlPage =
      isPage &&
      !/\.[a-z0-9]+$/i.test(url.pathname) &&
      (url.pathname === '/about' || url.pathname.startsWith('/blog/') || url.pathname.startsWith('/tools/'))
    if (isHtmlPage) {
      const page = await env.ASSETS.fetch(new URL(`${url.pathname.replace(/\/+$/, '')}.html`, url))
      if (page.ok && (page.headers.get('content-type') ?? '').includes('text/html')) return page
    }

    const isManifest =
      url.pathname === '/manifest.webmanifest' &&
      (request.method === 'GET' || request.method === 'HEAD')

    if (isManifest) {
      const asset = await env.ASSETS.fetch(new URL('/manifest.webmanifest', url))
      if (!asset.ok) return asset

      let manifest
      try {
        // Clone so a non-JSON asset (for example the SPA fallback) can still be
        // returned untouched instead of failing the manifest request.
        manifest = await asset.clone().json()
      } catch {
        return asset
      }

      const apps = manifest.related_applications
      if (!Array.isArray(apps)) return asset

      manifest.related_applications = apps.map((app) =>
        app && app.platform === 'webapp' ? { ...app, id: `${url.origin}/` } : app,
      )

      return new Response(request.method === 'HEAD' ? null : JSON.stringify(manifest), {
        headers: {
          'content-type': 'application/manifest+json',
          'cache-control': 'no-store',
        },
      })
    }

    return env.ASSETS.fetch(request)
  },
}
