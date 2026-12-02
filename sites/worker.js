// The web app manifest needs an absolute related-app id: Chrome's desktop
// getInstalledRelatedApps() silently skips a relative one, and a static asset
// cannot know which host it was deployed on. The request origin is the origin
// the installed app belongs to, so preview, production and custom domains each
// get their own correct id. Everything else is served straight from the assets.
export default {
  async fetch(request, env) {
    const url = new URL(request.url)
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
