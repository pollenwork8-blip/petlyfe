import { useEffect, useState } from 'react'
import { Icon, type IconName } from '../lib/icons'
import { loadOverview, loadSession, type Overview } from './adminApi'
import { AccountsPanel } from './panels/AccountsPanel'
import { DownloadsPanel } from './panels/DownloadsPanel'
import { EnquiriesPanel } from './panels/EnquiriesPanel'
import { EventsPanel } from './panels/EventsPanel'
import { LaunchPanel } from './panels/LaunchPanel'
import { MarketPanel } from './panels/MarketPanel'
import { PaymentsPanel } from './panels/PaymentsPanel'
import { PushPanel } from './panels/PushPanel'
import { ShopPanel } from './panels/ShopPanel'

type Tab =
  | 'overview'
  | 'accounts'
  | 'market'
  | 'shop'
  | 'enquiries'
  | 'payments'
  | 'push'
  | 'events'
  | 'downloads'
  | 'launch'

const TABS: { id: Tab; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'accounts', label: 'Accounts' },
  { id: 'market', label: 'Market' },
  { id: 'shop', label: 'Shop' },
  { id: 'enquiries', label: 'Enquiries' },
  { id: 'payments', label: 'Payments' },
  { id: 'push', label: 'Push' },
  { id: 'events', label: 'Events' },
  { id: 'downloads', label: 'Downloads' },
  { id: 'launch', label: 'Launch' },
]

const KEY_NAME = 'petlyfe.admin.key'
const TAB_NAME = 'petlyfe.admin.tab'

/** The five sections on the phone's bottom bar. The rest sit under More. */
const PRIMARY: { id: Tab; icon: IconName }[] = [
  { id: 'overview', icon: 'home' },
  { id: 'accounts', icon: 'users' },
  { id: 'market', icon: 'store' },
  { id: 'enquiries', icon: 'comment' },
  { id: 'events', icon: 'star' },
]

function readKey(): string {
  try {
    return sessionStorage.getItem(KEY_NAME) ?? ''
  } catch {
    return ''
  }
}

/** The section last opened in this tab, so a refresh keeps the place. */
function readTab(): string {
  try {
    return sessionStorage.getItem(TAB_NAME) ?? ''
  } catch {
    return ''
  }
}

function storeTab(value: Tab): void {
  try {
    sessionStorage.setItem(TAB_NAME, value)
  } catch {
    /* private mode: the tab opens on Overview */
  }
}

function storeKey(value: string): void {
  try {
    if (value) sessionStorage.setItem(KEY_NAME, value)
    else sessionStorage.removeItem(KEY_NAME)
  } catch {
    /* private mode: the key lasts until this page closes */
  }
}

/** The Super admin dashboard: one place for the accounts, the sales and the sends. */
export function AdminConsole() {
  const [adminKey, setAdminKey] = useState(readKey)
  const [ready, setReady] = useState(false)
  const [checking, setChecking] = useState(false)
  const [error, setError] = useState('')
  const [tab, setTab] = useState<Tab>(() => {
    const saved = readTab()
    // Waitlist now lives inside Launch, so an old saved place still opens it.
    if (saved === 'waitlist') return 'launch'
    return TABS.some((item) => item.id === saved) ? (saved as Tab) : 'overview'
  })
  const [moreOpen, setMoreOpen] = useState(false)

  const open = async (value: string) => {
    const key = value.trim()
    if (!key) {
      setError('Enter the admin key.')
      return
    }
    setChecking(true)
    const session = await loadSession(key)
    setChecking(false)
    if (!session?.ok) {
      setError('That key did not open the dashboard. Check it and try again.')
      return
    }
    storeKey(key)
    setAdminKey(key)
    setError('')
    setReady(true)
  }

  /** A new section starts at the top: a long list must not hide its heading. */
  const show = (next: Tab) => {
    setTab(next)
    setMoreOpen(false)
    storeTab(next)
    window.scrollTo(0, 0)
  }

  const more = TABS.filter((item) => !PRIMARY.some((primary) => primary.id === item.id))
  const inMore = more.some((item) => item.id === tab)

  // Escape closes the More menu, for a keyboard on a wide screen.
  useEffect(() => {
    if (!moreOpen) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMoreOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [moreOpen])

  const signOut = () => {
    storeKey('')
    setAdminKey('')
    setReady(false)
    setTab('overview')
  }

  if (!ready) {
    return (
      <div className="signin">
        <form
          className="signin-card"
          onSubmit={(event) => {
            event.preventDefault()
            void open(adminKey)
          }}
        >
          <div className="brand">
            <span className="mark" aria-hidden="true">
              PL
            </span>
            <div>
              <b>PetLyfe</b>
              <span className="sub">Super admin</span>
            </div>
          </div>
          <h1>Open the dashboard</h1>
          <p className="signin-note">
            Enter the admin key. It is the ADMIN_KEY saved with the deployment. This browser
            keeps it for this tab only.
          </p>
          <input
            type="password"
            aria-label="Admin key"
            placeholder="Admin key"
            autoComplete="current-password"
            value={adminKey}
            onChange={(event) => setAdminKey(event.target.value)}
          />
          {error && <p className="declined-reason">{error}</p>}
          <button type="submit" disabled={checking}>
            {checking ? 'Checking…' : 'Open dashboard'}
          </button>
        </form>
      </div>
    )
  }

  return (
    <>
    <div className="admin">
      <header className="topbar">
        <div className="brand">
          <span className="mark" aria-hidden="true">
            PL
          </span>
          <div>
            <b>PetLyfe</b>
            <span className="sub">Super admin</span>
          </div>
        </div>
        <div className="head-actions">
          {/* The sections with no room on the phone bar open from here. */}
          <div className="menu-wrap">
            <button
              type="button"
              className={'ghost more-btn' + (inMore ? ' on' : '')}
              aria-haspopup="menu"
              aria-expanded={moreOpen}
              onClick={() => setMoreOpen((open) => !open)}
            >
              <Icon name="more" size={18} />
              More
            </button>
            {moreOpen && (
              <div className="menu" role="menu" aria-label="More sections">
                {more.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    role="menuitem"
                    className={tab === item.id ? 'on' : undefined}
                    aria-current={tab === item.id ? 'page' : undefined}
                    onClick={() => show(item.id)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            )}
          </div>
          <button type="button" className="ghost" onClick={signOut}>
            Sign out
          </button>
        </div>
      </header>

      <nav className="tabs" aria-label="Dashboard sections">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={tab === item.id ? 'tab on' : 'tab'}
            aria-current={tab === item.id ? 'page' : undefined}
            onClick={() => show(item.id)}
          >
            {item.label}
          </button>
        ))}
      </nav>

      {tab === 'overview' && <OverviewPanel adminKey={adminKey} onOpen={show} />}
      {tab === 'accounts' && <AccountsPanel adminKey={adminKey} />}
      {tab === 'market' && <MarketPanel adminKey={adminKey} />}
      {tab === 'shop' && <ShopPanel adminKey={adminKey} />}
      {tab === 'enquiries' && <EnquiriesPanel adminKey={adminKey} />}
      {tab === 'payments' && <PaymentsPanel adminKey={adminKey} />}
      {tab === 'push' && <PushPanel adminKey={adminKey} />}
      {tab === 'events' && <EventsPanel adminKey={adminKey} />}
      {tab === 'downloads' && <DownloadsPanel adminKey={adminKey} />}
      {tab === 'launch' && <LaunchPanel adminKey={adminKey} />}
    </div>

    {/* On a phone, the sections sit under the thumb. The top strip stays for
        a wide screen, where there is room for all nine. */}
    <nav className="bottom-nav" aria-label="Dashboard sections">
      {PRIMARY.map((item) => (
        <button
          key={item.id}
          type="button"
          className={'bottom-item' + (tab === item.id ? ' on' : '')}
          aria-current={tab === item.id ? 'page' : undefined}
          onClick={() => show(item.id)}
        >
          <span className="nav-ic">
            <Icon name={item.icon} size={20} />
          </span>
          <em>{TABS.find((entry) => entry.id === item.id)?.label}</em>
        </button>
      ))}
    </nav>

    {/* A tap anywhere else closes the menu. */}
    {moreOpen && (
      <button
        type="button"
        className="menu-scrim"
        aria-label="Close the menu"
        onClick={() => setMoreOpen(false)}
      />
    )}
    </>
  )
}

/** The front page: the counts, and the work that waits. */
function OverviewPanel({
  adminKey,
  onOpen,
}: {
  adminKey: string
  onOpen: (tab: Tab) => void
}) {
  const [data, setData] = useState<Overview | null>(null)
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)

  const load = async () => {
    setLoading(true)
    const next = await loadOverview(adminKey)
    setData(next)
    setFailed(next === null)
    setLoading(false)
  }

  useEffect(() => {
    void load()
    // The key only changes on sign-in, which mounts this panel again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adminKey])

  const show = (value: number | undefined) => (loading ? '…' : value === undefined ? '—' : value)

  return (
    <>
      <div className="panel-head">
        <h2>Overview</h2>
        <button type="button" className="ghost" onClick={() => void load()} disabled={loading}>
          {loading ? 'Loading…' : 'Refresh'}
        </button>
      </div>
      {failed && (
        <p className="declined-reason">
          <b>Could not read the counts</b>
          Check the admin key and the connection, then refresh.
        </p>
      )}

      <section className="stats">
        <div className="stat">
          <b>{show(data?.accounts)}</b>
          <span>Accounts</span>
        </div>
        <div className="stat">
          <b>{show(data?.pets)}</b>
          <span>Pets</span>
        </div>
        <div className="stat">
          <b>{show(data?.plus)}</b>
          <span>Care plans active</span>
        </div>
        <div className="stat">
          <b>{show(data?.phones)}</b>
          <span>Phones with push</span>
        </div>
      </section>

      <section className="stats">
        <div className="stat">
          <b>{show(data?.downloads)}</b>
          <span>Installs</span>
        </div>
        <div className="stat">
          <b>{show(data?.pendingListings)}</b>
          <span>Listings waiting</span>
        </div>
        <div className="stat">
          <b>{show(data?.newEnquiries)}</b>
          <span>New enquiries</span>
        </div>
        <div className="stat">
          <b>{show(data?.events)}</b>
          <span>Events published</span>
        </div>
      </section>

      <h2>Needs a look</h2>
      {data && data.pendingListings === 0 && data.newEnquiries === 0 && data.launchLeft === 0 ? (
        <p className="empty">Nothing waits. The list is clear.</p>
      ) : (
        <div className="todo">
          {data && data.pendingListings > 0 && (
            <button type="button" className="todo-row" onClick={() => onOpen('market')}>
              <span>
                <b>{data.pendingListings}</b> listing{data.pendingListings === 1 ? '' : 's'} to
                review
              </span>
              <span aria-hidden="true">→</span>
            </button>
          )}
          {data && data.newEnquiries > 0 && (
            <button type="button" className="todo-row" onClick={() => onOpen('enquiries')}>
              <span>
                <b>{data.newEnquiries}</b> new enquir{data.newEnquiries === 1 ? 'y' : 'ies'}
              </span>
              <span aria-hidden="true">→</span>
            </button>
          )}
          {data && data.launchLeft > 0 && (
            <button type="button" className="todo-row" onClick={() => onOpen('launch')}>
              <span>
                <b>{data.launchLeft}</b> launch name{data.launchLeft === 1 ? '' : 's'} not mailed
              </span>
              <span aria-hidden="true">→</span>
            </button>
          )}
        </div>
      )}
    </>
  )
}
