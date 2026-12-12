// Offline shell for PetLyfe. Hashed build assets are cached on first use;
// navigations stay network-first so a new deploy is picked up straight away,
// with the cached shell as the fallback when there is no signal.
const CACHE = 'petlyfe-shell-v9'
// A weak signal can hang instead of failing, so give the network a short leash
// before falling back to the cached shell.
const NETWORK_TIMEOUT = 4000

function timedFetch(request) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), NETWORK_TIMEOUT)
  return fetch(request, { signal: controller.signal }).finally(() => clearTimeout(timer))
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(['./app']))
      .catch(() => undefined)
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  )
})

// A push message from the daily job. The body is written by the server; a
// message that arrives without one still opens the app.
self.addEventListener('push', (event) => {
  let message = {}
  try {
    message = event.data ? event.data.json() : {}
  } catch {
    message = {}
  }
  const title = typeof message.title === 'string' && message.title ? message.title : 'PetLyfe'
  const body =
    typeof message.body === 'string' && message.body
      ? message.body
      : 'Open PetLyfe to see what needs a tap today.'

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: './icons/petlyfe-icon-192.png',
      badge: './icons/petlyfe-icon-192.png',
      tag: typeof message.tag === 'string' ? message.tag : undefined,
      data: { url: typeof message.url === 'string' && message.url ? message.url : './app' },
    }),
  )
})

// A tap on the message opens the app, or brings it back to the front.
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const target = new URL(
    (event.notification.data && event.notification.data.url) || './app',
    self.location.origin,
  ).href

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
      for (const client of windows) {
        if (client.url.startsWith(target) && 'focus' in client) return client.focus()
      }
      return self.clients.openWindow(target)
    }),
  )
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') return

  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return
  // API answers are live data: an enquiry closed a minute ago must not come
  // back from the cache as still open.
  if (url.pathname.startsWith('/api/')) return

  if (request.mode === 'navigate') {
    // Only the app itself is the offline shell; other pages (the public home
    // page) must never be written over it, or the app boots as the wrong page.
    const isShell = url.pathname === '/app' || url.pathname === '/app.html'

    event.respondWith(
      timedFetch(request)
        .then((response) => {
          if (isShell && response.ok) {
            const copy = response.clone()
            void caches.open(CACHE).then((cache) => cache.put('./app', copy))
          }
          return response
        })
        .catch(async () => {
          const hit = isShell
            ? await caches.match('./app')
            : await caches.match(request)
          return hit ?? Response.error()
        }),
    )
    return
  }

  event.respondWith(
    caches.match(request).then((hit) => {
      if (hit) return hit
      return timedFetch(request).then((response) => {
        if (response.ok && response.type === 'basic') {
          const copy = response.clone()
          void caches.open(CACHE).then((cache) => cache.put(request, copy))
        }
        return response
      })
    }),
  )
})
