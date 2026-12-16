import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { SyncConflict } from './components/ui/SyncConflict'
import { ToastProvider } from './components/ui/Toast'
import { startHaptics } from './lib/haptics'
import { PetProvider } from './store/PetStore'
import { INSTALLED_KEY } from './lib/storage'
import { reportInstalledDownload } from './lib/install'
import './index.css'

const root = document.getElementById('root')
if (!root) throw new Error('Missing #root element')

// Remember installs started from the app, so a later visit to the public
// homepage can offer “Open app” even where the related-apps query is unavailable.
window.addEventListener('appinstalled', () => {
  try {
    localStorage.setItem(INSTALLED_KEY, '1')
  } catch {
    /* storage unavailable: the homepage falls back to its install flow */
  }
})

// A launch of the installed app also counts as a finished download, which keeps
// the admin total right when the install event never reached a page.
reportInstalledDownload()

// Every tap on a control buzzes once, where the phone can feel it.
startHaptics()

// Keeps the app usable with no signal, which is when a lost-pet poster is needed.
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('/sw.js').catch(() => undefined)
  })
}

createRoot(root).render(
  <StrictMode>
    <PetProvider>
      <ToastProvider>
        <App />
        <SyncConflict />
      </ToastProvider>
    </PetProvider>
  </StrictMode>,
)
