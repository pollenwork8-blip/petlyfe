/**
 * PetLyfe "Download app" — the one place that decides what a download does.
 *
 * Every download button on the site carries an attribute, and this file routes
 * it:
 *
 *   data-install       the full install flow: already installed → open the app;
 *                      a store listing → that listing; Chromium's install prompt
 *                      → the prompt; iPhone/Android → the install sheet steps
 *                      below; anything else → the app at /.
 *   data-download-app  store routing only: a configured store listing wins,
 *                      otherwise the link's own href ("/" opens the app).
 *
 * The PetLyfe app is one web app: the same build runs on iPhone, Android and a
 * desktop, installs to the home screen or desktop, and opens full-screen
 * without a browser bar. Sign up and log in happen in the installed app only,
 * so a browser tab at /app shows the install steps instead of the forms. That
 * is the download today, and it needs no store.
 *
 * When a store listing goes live, put its URL in the matching slot below. Every
 * download button reads this file, so switching from install-in-browser to a
 * store link is a one-line change per platform. Leave a slot empty while that
 * platform has no listing: its buttons fall back to opening the app.
 *
 * Keep the URLs as full https links, for example
 *   ios:     'https://apps.apple.com/za/app/petlyfe/id0000000000'
 *   android: 'https://play.google.com/store/apps/details?id=za.co.petlyfe.app'
 */
window.PETLYFE_STORES = {
  ios: '',
  android: '',
}

;(function () {
  var stores = window.PETLYFE_STORES || {}
  var ua = navigator.userAgent || ''
  var isIOS =
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  var isAndroid = /Android/i.test(ua)
  var platform = isIOS ? 'ios' : isAndroid ? 'android' : 'other'
  var storeUrl = stores[platform] || ''

  // The admin counts finished installs, so one report goes out per device. The
  // done flag is saved only after the server confirms the row, and the app
  // bundle uses the same flag and value. A failed report tries again next time.
  var DOWNLOADED_KEY = 'petlyfe.downloaded'
  var DOWNLOADED_SENT = 'sent'
  // The server accepts ios, android or desktop. The homepage's third branch is
  // 'other' for its store lookup, so map it to desktop for the report.
  var reportPlatform = platform === 'other' ? 'desktop' : platform
  var reporting = false
  function reportDownload() {
    try {
      if (localStorage.getItem(DOWNLOADED_KEY) === DOWNLOADED_SENT) return
    } catch (error) {
      /* storage blocked: send the count anyway */
    }
    if (reporting) return
    reporting = true
    try {
      fetch('/api/downloads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ platform: reportPlatform }),
        keepalive: true,
      })
        .then(function (response) {
          if (!response.ok) return
          try {
            localStorage.setItem(DOWNLOADED_KEY, DOWNLOADED_SENT)
          } catch (error) {
            /* storage blocked: the next launch reports again */
          }
        })
        .catch(function () {
          /* no count this time; the next launch tries again */
        })
        .finally(function () {
          reporting = false
        })
    } catch (error) {
      reporting = false
      /* the download still works without a count */
    }
  }
  addEventListener('appinstalled', reportDownload)

  function isStandalone() {
    return (
      window.matchMedia('(display-mode: standalone)').matches ||
      navigator.standalone === true
    )
  }

  // Opening the installed app from the home screen is a finished install too.
  // The homepage is the manifest's start_url, so a home-screen launch lands
  // here rather than on /app; report it the same way.
  if (isStandalone()) reportDownload()

  // A normal tab cannot report display-mode, so an install is also remembered
  // here once it happens. Chrome can additionally report this origin's web app
  // through getInstalledRelatedApps(); Safari and Firefox cannot, and there the
  // download wording plus the install sheet stay the fallback.
  var INSTALLED_KEY = 'petlyfe.installed'
  var installedInBrowser = false
  try {
    installedInBrowser = localStorage.getItem(INSTALLED_KEY) === '1'
  } catch (error) {
    /* storage unavailable: fall back to display-mode alone */
  }

  function isInstalled() {
    return isStandalone() || installedInBrowser
  }

  var installLinks = []
  var installPrompt = null

  // Chromium offers an install prompt; it is usable once, and only after this
  // listener has seen it.
  addEventListener('beforeinstallprompt', function (event) {
    event.preventDefault()
    installPrompt = event
  })

  function setInstallLabels() {
    var installed = isInstalled()
    installLinks.forEach(function (link) {
      if (!link.dataset.installLabel) link.dataset.installLabel = link.textContent.trim()
      link.textContent = installed ? 'Open app' : link.dataset.installLabel
    })
  }

  function detectInstalledApp() {
    if (typeof navigator.getInstalledRelatedApps !== 'function') return
    navigator
      .getInstalledRelatedApps()
      .then(function (apps) {
        var webapp = Array.isArray(apps)
          ? apps.some(function (app) {
              return app && app.platform === 'webapp'
            })
          : false
        if (!webapp) return
        installedInBrowser = true
        setInstallLabels()
      })
      .catch(function () {
        /* detection unavailable: keep the download and instructions flow */
      })
  }

  // Sheet copy lives here, so both platforms' steps sit in one place. The sheet
  // markup is only on pages that offer data-install; without it this returns
  // false and the caller opens the app instead.
  var INSTALL_SHEETS = {
    ios: {
      title: 'Install PetLyfe on your iPhone',
      lede: 'PetLyfe installs straight from Safari — there is no store download. Sign up and log in happen in the app only, so add PetLyfe to your home screen first.',
      steps: [
        'Open PetLyfe in Safari on this device.',
        'Tap the Share button in the toolbar.',
        'Choose “Add to Home Screen”, then tap Add.',
      ],
      note: 'On iPad, the Share button sits at the top of the screen.',
    },
    android: {
      title: 'Install PetLyfe on your Android phone',
      lede: 'PetLyfe installs straight from Chrome — there is no store download. Sign up and log in happen in the app only, so add PetLyfe to your home screen first.',
      steps: [
        'Open this page in Chrome on this device.',
        'Tap the ⋮ menu in the top-right corner.',
        'Choose “Install app” or “Add to Home screen”.',
      ],
      note: '',
    },
    desktop: {
      title: 'Install PetLyfe on this computer',
      lede: 'Sign up and log in happen in the app only. Install PetLyfe on this computer, then open it from your desktop.',
      steps: [
        'In Chrome or Edge, click the install icon in the address bar and choose Install.',
        'In Safari, open the File menu and choose “Add to Dock”.',
        'Firefox cannot install the app: open this page in Chrome, Edge or Safari.',
      ],
      note: 'Already installed? Open PetLyfe from your desktop.',
    },
  }

  var sheetReturn = null

  function closeSheet() {
    var sheet = document.getElementById('installSheet')
    var backdrop = document.getElementById('installBackdrop')
    if (!sheet || !backdrop) return
    sheet.hidden = true
    backdrop.hidden = true
    document.body.classList.remove('sheet-open')
    if (sheetReturn) sheetReturn.focus()
    sheetReturn = null
  }

  function openSheet(kind, trigger) {
    var sheet = document.getElementById('installSheet')
    var backdrop = document.getElementById('installBackdrop')
    if (!sheet || !backdrop) return false

    var copy = INSTALL_SHEETS[kind]
    sheetReturn = trigger
    document.getElementById('installTitle').textContent = copy.title
    document.getElementById('installLede').textContent = copy.lede
    document.getElementById('installSteps').replaceChildren(
      ...copy.steps.map(function (text) {
        var item = document.createElement('li')
        item.textContent = text
        return item
      }),
    )
    var note = document.getElementById('installNote')
    note.textContent = copy.note
    note.hidden = !copy.note
    sheet.hidden = false
    backdrop.hidden = false
    document.body.classList.add('sheet-open')
    document.getElementById('installClose').focus()
    return true
  }

  function bindSheet() {
    var sheet = document.getElementById('installSheet')
    var backdrop = document.getElementById('installBackdrop')
    var close = document.getElementById('installClose')
    var done = document.getElementById('installDone')
    if (!sheet || !backdrop || !close || !done) return
    close.addEventListener('click', closeSheet)
    done.addEventListener('click', closeSheet)
    backdrop.addEventListener('click', closeSheet)
    addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && !sheet.hidden) closeSheet()
    })
  }

  // data-install: an app already on the device opens straight to auth or the
  // last screen, a store listing is the download when there is one, and the
  // install prompt or the share-sheet steps cover everything else.
  async function install(event, link) {
    event.preventDefault()
    if (isInstalled()) {
      location.href = '/app'
      return
    }
    if (storeUrl) {
      location.href = storeUrl
      return
    }
    if (installPrompt) {
      var prompt = installPrompt
      installPrompt = null
      await prompt.prompt()
      var choice = await prompt.userChoice
      if (choice && choice.outcome === 'accepted') return
    }
    if (openSheet(isIOS ? 'ios' : isAndroid ? 'android' : 'desktop', link)) return
    // No sheet on this page: the app's own install page has the steps.
    location.href = '/app'
  }

  // data-download-app: the listing wins over the in-browser install, but never
  // over an app that is already on this device.
  function followStore(event) {
    if (!storeUrl || isInstalled()) return
    event.preventDefault()
    location.href = storeUrl
  }

  function wire() {
    installLinks = Array.prototype.slice.call(document.querySelectorAll('[data-install]'))
    if (installLinks.length > 0) {
      bindSheet()
      setInstallLabels()
      void detectInstalledApp()
      window
        .matchMedia('(display-mode: standalone)')
        .addEventListener?.('change', setInstallLabels)
      addEventListener('appinstalled', function () {
        installedInBrowser = true
        try {
          localStorage.setItem(INSTALLED_KEY, '1')
        } catch (error) {
          /* storage unavailable: the label still updates for this page */
        }
        setInstallLabels()
      })
      installLinks.forEach(function (link) {
        link.addEventListener('click', function (event) {
          void install(event, link)
        })
      })
    }

    Array.prototype.slice
      .call(document.querySelectorAll('[data-download-app]'))
      .forEach(function (link) {
        link.addEventListener('click', followStore)
      })
  }

  // Read by pages that want the same decision before doing their own routing.
  window.petlyfeApp = {
    platform: platform,
    storeUrl: storeUrl,
    isInstalled: isInstalled,
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', wire)
  } else {
    wire()
  }
})()
