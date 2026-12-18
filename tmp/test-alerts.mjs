import { chromium } from 'playwright-core'
const exe = '/workspace/homes/819b6fb42ff5e7457369ad80/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell'
const browser = await chromium.launch({ executablePath: exe })
const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
let posted = null
await page.route('**/api/push-key', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ key: 'B'.repeat(87) }) }))
await page.route('**/api/launch-alerts', (r) => { posted = r.request().postDataJSON(); return r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }) })
await page.addInitScript(() => {
  const reg = {
    pushManager: {
      getSubscription: async () => null,
      subscribe: async () => ({ endpoint: 'https://push.test/abc', getKey: () => new ArrayBuffer(16) }),
    },
  }
  Object.defineProperty(navigator, 'serviceWorker', { value: { register: async () => reg, ready: Promise.resolve(reg) }, configurable: true })
  Object.defineProperty(window, 'PushManager', { value: function PushManager() {}, configurable: true })
  Object.defineProperty(window, 'Notification', {
    value: class Notification { static permission = 'default'; static requestPermission = async () => 'granted' },
    configurable: true,
  })
})
await page.goto('http://localhost:3000/launch.html')
await page.fill('#email', '  Me@Example.com ')
await page.click('#alerts')
await page.waitForTimeout(600)
console.log('message:', JSON.stringify(await page.textContent('#way-msg')))
console.log('posted:', JSON.stringify(posted))
await browser.close()
