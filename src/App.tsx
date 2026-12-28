import { Suspense, lazy, useEffect, useRef, useState } from 'react'
import { Header } from './components/layout/Header'
import { Nav } from './components/layout/Nav'
import { PetSwitcher } from './components/layout/PetSwitcher'
import { SubTabs } from './components/layout/SubTabs'
import { FoundingSheet } from './components/ui/FoundingSheet'
import { useToast } from './components/ui/Toast'
import { Walkthrough, type WalkthroughMode } from './components/ui/Walkthrough'
import { AuthScreen } from './screens/AuthScreen'
import { InstallScreen } from './screens/InstallScreen'
import { MapScreen } from './screens/MapScreen'
import { ResetPasswordScreen } from './screens/ResetPasswordScreen'
import { SetupScreen } from './screens/SetupScreen'
import { SitterScreen } from './screens/SitterScreen'
import { emailLink, isRecoveryLink, linkError } from './lib/auth'
import { firstNameOf, markFoundingSeen, requestFoundingMail, syncFounding } from './lib/founding'
import { hasPetProfile } from './lib/pet'
import { usePlan } from './lib/plus'
import { isInstalled } from './lib/install'
import type { IconName } from './lib/icons'
import type { FlatRecord } from './lib/records'
import { SHOP_ENABLED } from './lib/shop'
import { sitterWeek, syncSitterWeek } from './lib/sitter'
import { setHapticsEnabled } from './lib/haptics'
import { loadPet, TAB_KEY } from './lib/storage'
import { dismissStoredTip, type TipId } from './lib/tips'
import { TRACKER_ENABLED, isTrackerActive } from './lib/tracker'
import { usePet } from './store/PetStore'
import type { AppState, Group, Tab } from './types'

// One list of screen modules: it feeds the lazy imports, the idle prefetch and
// the valid-tab check, so a new screen is added in exactly one place.
const MODULES = {
  profile: () => import('./screens/ProfileScreen'),
  vax: () => import('./screens/VaccinesScreen'),
  wallet: () => import('./screens/RecordsScreen'),
  files: () => import('./screens/PetFilesScreen'),
  claims: () => import('./screens/claims/ClaimsScreen'),
  safety: () => import('./screens/SafetyScreen'),
  market: () => import('./screens/MarketScreen'),
  neighbourhood: () => import('./screens/FriendsScreen'),
  shop: () => import('./screens/ShopScreen'),
  budget: () => import('./screens/BudgetScreen'),
  settings: () => import('./screens/AccountScreen'),
} as const

// The map is the landing screen, so it stays in the entry bundle.
const ProfileScreen = lazy(() =>
  MODULES.profile().then((m) => ({ default: m.ProfileScreen })),
)
const VaccinesScreen = lazy(() =>
  MODULES.vax().then((m) => ({ default: m.VaccinesScreen })),
)
const RecordsScreen = lazy(() =>
  MODULES.wallet().then((m) => ({ default: m.RecordsScreen })),
)
const PetFilesScreen = lazy(() =>
  MODULES.files().then((m) => ({ default: m.PetFilesScreen })),
)
const ClaimsScreen = lazy(() =>
  MODULES.claims().then((m) => ({ default: m.ClaimsScreen })),
)
const SafetyScreen = lazy(() =>
  MODULES.safety().then((m) => ({ default: m.SafetyScreen })),
)
const MarketScreen = lazy(() =>
  MODULES.market().then((m) => ({ default: m.MarketScreen })),
)
const FriendsScreen = lazy(() =>
  MODULES.neighbourhood().then((m) => ({ default: m.FriendsScreen })),
)
const ShopScreen = lazy(() => MODULES.shop().then((m) => ({ default: m.ShopScreen })))
const BudgetScreen = lazy(() => MODULES.budget().then((m) => ({ default: m.BudgetScreen })))
const AccountScreen = lazy(() =>
  MODULES.settings().then((m) => ({ default: m.AccountScreen })),
)

const TABS: Tab[] = [
  'activity',
  ...(Object.keys(MODULES) as Tab[]).filter((tab) => SHOP_ENABLED || tab !== 'shop'),
]

function ScreenSkeleton() {
  return (
    <div className="screen-skeleton" aria-hidden="true">
      <div className="sk sk-card" />
      <div className="sk sk-line" />
      <div className="sk sk-card" />
    </div>
  )
}

type Section = { tab: Tab; label: string; icon?: IconName }

// A tab's label and its bottom-nav group live here. Screens in no group
// (budget, settings) open from header shortcuts or body links, so no
// bottom-nav item lights up.
const SECTIONS: Record<Group, Section[]> = {
  activity: [{ tab: 'activity', label: 'Activity', icon: 'track' }],
  pet: [
    { tab: 'profile', label: 'Profile', icon: 'paw' },
    { tab: 'vax', label: 'Vaccines', icon: 'syringe' },
    { tab: 'wallet', label: 'Records', icon: 'wallet' },
    { tab: 'files', label: 'Files', icon: 'file' },
    { tab: 'claims', label: 'Claims', icon: 'shield' },
  ],
  shop: SHOP_ENABLED ? [{ tab: 'shop', label: 'Shop', icon: 'shop' }] : [],
  market: [{ tab: 'market', label: 'Market', icon: 'store' }],
  neighbourhood: [{ tab: 'neighbourhood', label: 'Friends', icon: 'users' }],
}

// These screens show one pet at a time, so the switcher sits above them.
const PET_TABS: Tab[] = ['activity', 'profile', 'vax', 'wallet', 'files', 'claims', 'safety']

// The tab each home tip guide belongs to.
const TIP_TAB: Record<TipId, Tab> = {
  tasks: 'activity',
  claims: 'claims',
  insurance: 'safety',
  sitter: 'profile',
}

// Saved tab ids survive renames: "map" became Activity, and Vet now lives on Safety.
// "vet" and the retired "safety" tab now land on the Market.
const LEGACY_TABS: Record<string, Tab> = { map: 'activity', vet: 'market', safety: 'market' }

/** One Friends post named by a notification link, or null for a normal visit. */
function postTarget(): { forumId: string; postId: string } | null {
  try {
    const params = new URLSearchParams(window.location.search)
    const postId = (params.get('post') ?? '').trim()
    if (!postId) return null
    return { forumId: (params.get('forum') ?? '').trim(), postId }
  } catch {
    return null
  }
}

/** The sitter link token in the address bar, or null for a normal visit. */
function shareToken(): string | null {
  try {
    const params = new URLSearchParams(window.location.search)
    return params.has('share') ? (params.get('share') ?? '').trim() : null
  } catch {
    return null
  }
}

function loadTab(state: AppState): Tab {
  // Activity opens by default once a tracker is active. Other accounts start on
  // the profile, but may return to Activity when they have a pet profile.
  const tracked = TRACKER_ENABLED && isTrackerActive(state.tracker)
  const canActivity = tracked || hasPetProfile(state.pet)
  // A business account has no pet to show, so its home is the Market listing card.
  const home: Tab = tracked ? 'activity' : state.acct.kind === 'business' ? 'market' : 'profile'
  try {
    // Marketing links can name a screen, e.g. /?tab=shop from the waitlist.
    const requested = new URLSearchParams(window.location.search).get('tab')
    const saved = requested ?? localStorage.getItem(TAB_KEY)
    const id = saved ? (LEGACY_TABS[saved] ?? saved) : null
    if (id && TABS.includes(id as Tab)) {
      if (id === 'activity' && !canActivity) return home
      return id as Tab
    }
  } catch {
    /* storage unavailable: start on a screen that works today */
  }
  return home
}

function groupOf(tab: Tab): Group | null {
  for (const group of Object.keys(SECTIONS) as Group[]) {
    if (SECTIONS[group].some((section) => section.tab === tab)) return group
  }
  return null
}

export function App() {
  const { state, session, signOut, update } = usePet()
  const { notify } = useToast()
  const plan = usePlan()
  const careOn = plan.ready && plan.active
  const [tab, setTab] = useState<Tab>(() => loadTab(state))
  const [tour, setTour] = useState<WalkthroughMode | null>(null)
  // First-run hello: after pet setup, Friends opens with a short hello post.
  const [hello, setHello] = useState(false)
  // Read before Supabase consumes the link's tokens: only a reset link needs
  // the extra step, a confirmation link goes straight into the app.
  const [recovering, setRecovering] = useState(() => isRecoveryLink())
  // A page opened from an emailed link is let past the install gate: a mail app
  // always opens a browser, so the link has to finish there. A normal visit
  // still gets the install steps.
  const [linked] = useState(() => emailLink())
  // A sitter link opens the read-only care page for anyone who holds it.
  const [share] = useState<string | null>(() => shareToken())
  // The last sub-tab visited in each group, so tapping a bottom-nav item returns
  // you to where you were (Vaccines, Records, …) instead of resetting to Profile.
  const [recent, setRecent] = useState<Partial<Record<Group, Tab>>>({})
  // Set when another screen opens Safety at a particular section.
  const [safetyTarget, setSafetyTarget] = useState<string | null>(null)
  // Set when the profile opens Account straight at Billing.
  const [accountTarget, setAccountTarget] = useState<string | null>(null)
  // Set when a due row on the Today card opens Records at a section.
  const [recordsTarget, setRecordsTarget] = useState<string | null>(null)
  // Slide of Today's log to show when Activity opens: 0 today, 2 weekly plan.
  const [logSlide, setLogSlide] = useState(0)
  // The home tip the owner tapped, kept as a guide on the screen it opened.
  const [tipGuide, setTipGuide] = useState<TipId | null>(null)
  // On Friends, the top bar and bottom nav step aside while reading the feed.
  const [chromeMin, setChromeMin] = useState(false)
  // The last weekly plan sent to the sitter link, so one plan is not sent twice.
  const weekSync = useRef('')
  // The one-time Founding member sheet, shown on the second day the app opens.
  const [foundingSheet, setFoundingSheet] = useState(false)
  // A post opened from the notification bell or a push link.
  const [friendsTarget, setFriendsTarget] = useState<{ forumId: string; postId: string } | null>(() =>
    postTarget(),
  )
  const group = groupOf(tab)
  const sections = group ? SECTIONS[group] : []

  // The buzz follows the account setting; the switch in Account changes it at once.
  useEffect(() => {
    setHapticsEnabled(state.acct.haptics !== false)
  }, [state.acct.haptics])

  // Founding members: count today's app open, keep the first name on posts in
  // step with the owner name, and show the one-time sheet from the second day.
  const ownerName = state.acct.owner
  useEffect(() => {
    if (!session || share !== null) return
    let live = true
    const count = () => {
      void syncFounding(ownerName).then((result) => {
        if (!live || !result?.celebrate) return
        setFoundingSheet(true)
        // The first time the sheet shows, send the Founding member mail once.
        void requestFoundingMail()
      })
    }
    count()
    // A phone can keep the app open overnight; a new day counts when it wakes.
    const wake = () => {
      if (document.visibilityState === 'visible') count()
    }
    document.addEventListener('visibilitychange', wake)
    window.addEventListener('online', count)
    return () => {
      live = false
      document.removeEventListener('visibilitychange', wake)
      window.removeEventListener('online', count)
    }
  }, [session, share, ownerName])

  // Every task the owner adds or removes in the weekly plan updates the active
  // sitter link, so the sitter page follows the plan without a new link.
  useEffect(() => {
    if (!session || !careOn) return
    const push = () => {
      if (document.visibilityState === 'hidden') return
      void syncSitterWeek(state.active, state.week ?? [])
    }
    const signature = state.active + '|' + JSON.stringify(sitterWeek(state.week ?? []))
    if (weekSync.current !== signature) {
      weekSync.current = signature
      push()
    }
    window.addEventListener('online', push)
    return () => window.removeEventListener('online', push)
  }, [session, state.active, state.week, careOn])

  useEffect(() => {
    if (!safetyTarget && !accountTarget && !recordsTarget) window.scrollTo(0, 0)
    if (tab !== 'activity') setLogSlide(0)
    try {
      localStorage.setItem(TAB_KEY, tab)
    } catch {
      /* storage unavailable: navigation still works for this session */
    }
    if (group) setRecent((prev) => (prev[group] === tab ? prev : { ...prev, [group]: tab }))
  }, [tab, group])

  // A guide belongs to the screen its tip opened. Leaving that screen closes
  // the guide; the tip stays on Home until it is used or closed.
  useEffect(() => {
    if (tipGuide && TIP_TAB[tipGuide] !== tab) setTipGuide(null)
  }, [tab, tipGuide])

  // The Friends timeline gets the full screen: scrolling down minimises the top
  // bar and bottom nav, and scrolling up or reaching the top brings them back.
  useEffect(() => {
    if (tab !== 'neighbourhood') {
      setChromeMin(false)
      return
    }
    let last = window.scrollY
    let frame = 0
    const onScroll = () => {
      if (frame) return
      frame = window.requestAnimationFrame(() => {
        frame = 0
        const now = window.scrollY
        if (now < 72) setChromeMin(false)
        else if (now > last + 8) setChromeMin(true)
        else if (now < last - 8) setChromeMin(false)
        last = now
      })
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      if (frame) window.cancelAnimationFrame(frame)
    }
  }, [tab])

  // A sitter has no account and no install, so the care page opens before
  // both checks. Only the token in the link decides what it shows.
  if (share !== null) {
    return (
      <div className="app auth-shell sitter-shell">
        <main>
          <SitterScreen token={share} />
        </main>
      </div>
    )
  }

  // Sign up and log in belong to the installed app. A browser tab gets the
  // install steps instead, so the web never shows the forms. The dev build is
  // the exception: work on the app, the tracker screens included, runs in a
  // normal tab and never shows the gate.
  if (!import.meta.env.DEV && !isInstalled() && !linked) {
    return (
      <div className="app auth-shell">
        <main>
          {/* An expired link says so here, where the link landed. */}
          <InstallScreen notice={linkError() ?? undefined} />
        </main>
      </div>
    )
  }

  /** A due row on the Today card opens its own screen: Vaccines for a shot,
      and Records at the section that holds a health record, visit or reminder. */
  function openRecord(record: FlatRecord) {
    if (record.kind === 'vax') {
      setRecordsTarget(null)
      setTab('vax')
      return
    }
    setRecordsTarget(
      record.kind === 'appt' ? 'vet-appointments' : record.kind === 'rem' ? 'care-reminders' : null,
    )
    setTab('wallet')
  }

  /** Open the screen for a home tip, and keep the tip there as a guide. */
  function openTip(id: TipId) {
    if (id === 'tasks') {
      setLogSlide(2)
      setTab('activity')
    } else if (id === 'claims') {
      setTab('claims')
    } else if (id === 'insurance') {
      setSafetyTarget('safety-insurance')
      setTab('safety')
    } else {
      return
    }
    setTipGuide(id)
  }

  /** Close the guide and retire its tip, so Home moves on to the next one. */
  function closeTipGuide() {
    if (tipGuide) dismissStoredTip(session, tipGuide)
    setTipGuide(null)
  }

  function goToGroup(next: Group) {
    const target = recent[next] ?? SECTIONS[next][0].tab
    // Re-tapping the tab you are already on scrolls back to the top.
    if (target === tab) {
      window.scrollTo({ top: 0, behavior: 'smooth' })
      return
    }
    setTab(target)
  }

  // Warm the other screens once the app has settled, so the first visit to each
  // one is instant instead of waiting on a chunk request.
  useEffect(() => {
    type Connection = { saveData?: boolean; effectiveType?: string }
    const connection = (navigator as Navigator & { connection?: Connection }).connection
    if (!session) return
    if (connection?.saveData || /2g|3g/.test(connection?.effectiveType ?? '')) return

    let cancelled = false
    const timer = window.setTimeout(() => {
      if (cancelled) return
      for (const load of Object.values(MODULES)) void load()
    }, 1800)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [session])

  // The store only restores a session whose account still exists on this device.
  const signedIn = session

  // A reset link signs the account in first; the new password is asked for
  // once, before the records open.
  if (recovering) {
    return (
      <div className="app auth-shell">
        <main>
          <ResetPasswordScreen onDone={() => setRecovering(false)} />
        </main>
      </div>
    )
  }

  if (!signedIn) {
    return (
      <div className="app auth-shell">
        <main>
          <AuthScreen />
        </main>
      </div>
    )
  }

  // The pet role is the only active role. A new account goes straight to pet
  // setup; the business listing role stays hidden until it opens.
  const isBusiness = state.acct.kind === 'business'

  // A first pet or a newly added pet starts blank. Finish setup before the main
  // app opens, so the pet has a profile from the first visit. A second pet can
  // be cancelled: drop the blank pet and return to the first pet.
  if (!hasPetProfile(state.pet) && !isBusiness) {
    const cancelSetup = state.pets.some(
      (slot) => slot.id !== state.active && hasPetProfile(slot.pet),
    )
      ? () => {
          update((draft) => {
            const index = draft.pets.findIndex((slot) => slot.id === draft.active)
            const back = draft.pets.find(
              (slot) => slot.id !== draft.active && hasPetProfile(slot.pet),
            )
            if (index < 0 || !back) return
            draft.pets.splice(index, 1)
            loadPet(draft, back.id)
          })
          setTab('profile')
        }
      : undefined
    return (
      <div className="app auth-shell">
        <main>
          <SetupScreen
            onDone={(done) => {
              const pet = done?.petName || 'Your pet'
              // First run goes to Friends for a hello post. An added pet returns
              // to Activity with no tour and no tasks.
              if (cancelSetup) {
                setTab('activity')
                notify(pet + ' is all set.')
                return
              }
              setTab('neighbourhood')
              setHello(true)
              notify(pet + ' is all set. Say hi on Friends.')
            }}
            onCancel={cancelSetup}
          />
        </main>
      </div>
    )
  }

  return (
    <>
      <div className={chromeMin ? 'app chrome-min' : 'app'}>
        <Header
          active={tab}
          onOpenProfile={() => setTab('profile')}
          onOpenBudget={() => setTab('budget')}
          onOpenAccount={() => setTab('settings')}
          onOpenNotification={(target) => {
            setFriendsTarget({ ...target })
            setTab('neighbourhood')
          }}
        />
        <main>
          {PET_TABS.includes(tab) && <PetSwitcher />}
          {sections.length > 1 && <SubTabs items={sections} value={tab} onChange={setTab} />}
          <Suspense fallback={<ScreenSkeleton />}>
            {/* Switching pets remounts the screen so a half-filled form never
                carries one pet's values into another's. */}
            <div className="screen" key={tab + state.active}>
              {tab === 'activity' && (
                <MapScreen
                  onOpenProfile={() => setTab('profile')}
                  onOpenShop={() => setTab('shop')}
                  onOpenTab={setTab}
                  onOpenRecord={openRecord}
                  initialSlide={logSlide}
                  planGuide={tipGuide === 'tasks'}
                  onGuideClose={closeTipGuide}
                />
              )}
              {tab === 'profile' && (
                <ProfileScreen
                  onOpenLostAlert={() => {
                    setSafetyTarget('safety-alert')
                    setTab('safety')
                  }}
                  onOpenTab={setTab}
                  onOpenTip={openTip}
                  onOpenBilling={() => {
                    setAccountTarget('account-payments')
                    setTab('settings')
                  }}
                  onOpenCare={() => {
                    setAccountTarget('care')
                    setTab('settings')
                  }}
                  onOpenRecord={openRecord}
                />
              )}
              {tab === 'vax' && <VaccinesScreen />}
              {tab === 'wallet' && (
                <RecordsScreen
                  onOpenProfile={() => setTab('profile')}
                  target={recordsTarget}
                  onTargetDone={() => setRecordsTarget(null)}
                />
              )}
              {tab === 'files' && <PetFilesScreen onOpenCare={() => setTab('settings')} />}
              {tab === 'claims' && (
                <ClaimsScreen guide={tipGuide === 'claims'} onGuideClose={closeTipGuide} />
              )}
              {tab === 'safety' && (
                <SafetyScreen
                  onOpenProfile={() => setTab('profile')}
                  target={safetyTarget}
                  onTargetDone={() => setSafetyTarget(null)}
                  guide={tipGuide === 'insurance'}
                  onGuideClose={closeTipGuide}
                />
              )}
              {tab === 'market' && <MarketScreen />}
              {tab === 'neighbourhood' && (
                <FriendsScreen
                  target={friendsTarget}
                  hello={hello}
                  onHelloDone={() => setHello(false)}
                  onOpenCare={() => {
                    setAccountTarget('care')
                    setTab('settings')
                  }}
                />
              )}
              {tab === 'shop' && <ShopScreen />}
              {tab === 'budget' && (
                <BudgetScreen
                  onOpenVisit={(visitId) => {
                    setRecordsTarget('visit-' + visitId)
                    setTab('wallet')
                  }}
                />
              )}
              {tab === 'settings' && (
            <AccountScreen
              email={signedIn}
              target={accountTarget}
              onTargetDone={() => setAccountTarget(null)}
              onStartTour={(mode) => {
                setTab(mode === 'business' ? 'market' : 'activity')
                setTour(mode)
              }}
              onSignOut={() => {
                signOut()
                setTab('profile')
              }}
            />
          )}
            </div>
          </Suspense>
        </main>
      </div>
      <Nav active={group} onSelect={goToGroup} minimised={chromeMin} />
      {tour && (
        <Walkthrough
          mode={tour}
          petName={state.pet.name.trim() || 'Your pet'}
          onDone={() => setTour(null)}
          onOpen={(next) => {
            setTour(null)
            setTab(next)
            notify(
              next === 'neighbourhood'
                ? 'Welcome to Friends — say hello to your neighbours.'
                : 'Welcome to the Market.',
            )
          }}
        />
      )}
      {foundingSheet && (
        <FoundingSheet
          name={firstNameOf(ownerName) || state.acct.username}
          handle={state.acct.username}
          onClose={(openAccount) => {
            setFoundingSheet(false)
            void markFoundingSeen()
            if (openAccount) setTab('settings')
          }}
        />
      )}
    </>
  )
}
