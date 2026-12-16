import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import type { AppState, Credential } from '../types'
import {
  clearAuthHash,
  clearCloudSession,
  cloudSignOut,
  cloudUser,
  readSession,
  writeSession,
} from '../lib/auth'
import {
  cancelQueuedPush,
  claimHandle,
  flushPush,
  forgetOwner,
  pullData,
  pushData,
  queuePush,
  resetCloudData,
  type CloudCopy,
} from '../lib/cloud'
import { loadCommunity } from '../lib/community'
import { today } from '../lib/format'
import { mergeSitterTicks, type SitterTick } from '../lib/sitter'
import { normalizeUsername, USERNAME_PATTERN } from '../lib/username'
import {
  DEFAULT_USER_DATA,
  emptyPetSlot,
  loadPet,
  loadStore,
  markSaved,
  normalizeUserData,
  saveStore,
  savedAt,
  storedUserData,
  type Stored,
  type StoredUserData,
} from '../lib/storage'

type ClaimResult =
  | { ok: true; username: string }
  | { ok: false; reason: 'invalid' | 'taken' | 'locked' | 'offline' }

/**
 * How the newest save stands with the account: still going up, in the account,
 * or stayed on this phone because the write did not go through.
 */
export type CloudSync = { state: 'saved' | 'saving' | 'failed'; at: string | null }

type PetStore = {
  state: AppState
  session: string | null
  /** Null while no account is open, so the copy is on this phone only. */
  sync: CloudSync | null
  update: (mutate: (draft: AppState) => void) => void
  /** Add any new sitter Done taps to the pet's log, saving once if one is new. */
  applySitterTicks: (ticks: SitterTick[]) => void
  createUser: (credential: Credential) => void
  /**
   * Open an account on this device. The cloud password check just passed, so the
   * offline copy is refreshed with it; a link-created account has no offline
   * password until the first sign-in.
   */
  signIn: (email: string, credential?: { salt: string; hash: string }) => void
  signOut: () => void
  /**
   * Blank the account's cloud copy and this phone's copy, ready for the first
   * journey again. Returns false when the cloud write did not go through.
   */
  resetAccountOnline: () => Promise<boolean>
  /**
   * Open the app on the account a confirmation or reset link signed in at
   * Supabase, making the local account if this device has never held it.
   */
  openCloud: (credential?: { salt: string; hash: string; name?: string }) => Promise<boolean>
  /** Pet Friends handles are claimed once, at the account; there is no release. */
  claimUsername: (username: string) => Promise<ClaimResult>
  /** Show one of the account's other pets. */
  switchPet: (id: string) => void
  /** Add a blank pet and switch to it, ready to be filled in. */
  addPet: () => void
}

const PetContext = createContext<PetStore | null>(null)

export function PetProvider({ children }: { children: ReactNode }) {
  const store = useRef<Stored | null>(null)
  if (!store.current) store.current = loadStore()

  const [session, setSession] = useState<string | null>(() => {
    const email = readSession()
    return email && store.current?.users.some((user) => user.email === email) ? email : null
  })

  const [state, setState] = useState<AppState>(() => {
    const current = store.current as Stored
    const email = readSession()
    const active = email && current.users.some((user) => user.email === email) ? email : null
    const data = active ? current.data[active] : DEFAULT_USER_DATA
    return { users: current.users, ...normalizeUserData(data) }
  })

  /** Where the newest save stands with the account, shown in the claim editor. */
  const [sync, setSync] = useState<CloudSync | null>(null)

  /** Take the cloud copy as this device's copy, stamp and all. */
  const adopt = useCallback((current: Stored, email: string, copy: CloudCopy) => {
    current.data[email] = copy.data
    markSaved(current, email, copy.savedAt)
    saveStore(current)
    if (readSession() === email) {
      setState({ users: [...current.users], ...normalizeUserData(copy.data) })
    }
  }, [])

  /**
   * The two copies meet here — on sign-in, on reload, and after a save the
   * cloud refused — and the newer save wins. That means another device's later
   * edit replaces an older copy on this one, and this device's offline edits
   * still go up when they are the newer of the two.
   */
  const reconcile = useCallback(
    async (email: string) => {
      forgetOwner()
      const startedAt = savedAt(store.current as Stored, email)
      const cloud = await pullData()
      const current = store.current as Stored
      // An edit landed while the cloud was being read: let that save decide.
      if (savedAt(current, email) !== startedAt) return

      /** Send a copy and keep the screens told whether it arrived. */
      const send = (data: StoredUserData, at: string) => {
        setSync({ state: 'saving', at })
        void pushData(email, data, at).then((result) => {
          setSync({ state: result === 'saved' ? 'saved' : 'failed', at })
        })
      }

      const localAt = savedAt(current, email)
      if (!cloud) {
        const local = current.data[email]
        if (!local) return
        const at = localAt ?? new Date().toISOString()
        markSaved(current, email, at)
        saveStore(current)
        send(local, at)
        return
      }

      const cloudAt = new Date(cloud.savedAt).getTime()
      if (!localAt || cloudAt > new Date(localAt).getTime()) {
        adopt(current, email, cloud)
        setSync({ state: 'saved', at: cloud.savedAt })
        return
      }
      if (new Date(localAt).getTime() > cloudAt) {
        send(current.data[email], localAt)
      }
    },
    [adopt],
  )

  // A reload asks the cloud first, so a later save from another device is what
  // the screens open with rather than being overwritten by this older copy.
  useEffect(() => {
    if (session) void reconcile(session)
  }, [reconcile, session])

  // The stamp is the last save that went up, so the screens can show its age.
  useEffect(() => {
    if (!session) {
      setSync(null)
      return
    }
    setSync({ state: 'saved', at: savedAt(store.current as Stored, session) })
  }, [session])

  /**
   * Carry a cloud session into this browser: a confirmed email link, a reset
   * link, or a sign-in that happened before the app loaded. The record itself
   * is pulled by the reconcile that follows the session change.
   */
  const openCloud = useCallback(
    async (credential?: { salt: string; hash: string; name?: string }): Promise<boolean> => {
      const user = await cloudUser()
      if (!user) {
        clearAuthHash()
        return false
      }
      const current = store.current as Stored
      const known = current.users.find((item) => item.email === user.email)
      if (known) {
        // A reset link is the one moment the app holds the new password.
        if (credential) {
          known.salt = credential.salt
          known.hash = credential.hash
        }
      } else {
        current.users.push({
          name: credential?.name || user.name || user.email.split('@')[0],
          email: user.email,
          salt: credential?.salt ?? '',
          hash: credential?.hash ?? '',
          created: today(),
        })
      }
      if (!current.data[user.email]) {
        current.data[user.email] = storedUserData(normalizeUserData(DEFAULT_USER_DATA))
      }
      saveStore(current)
      writeSession(user.email)
      setSession(user.email)
      setState({ users: [...current.users], ...normalizeUserData(current.data[user.email]) })
      clearAuthHash()
      return true
    },
    [],
  )

  // Landing back from a confirmation or reset link: open on the account rather
  // than showing the sign-in form again.
  useEffect(() => {
    void openCloud()
  }, [openCloud])

  const persist = useCallback(
    (next: AppState) => {
      const current = store.current as Stored
      const { users, ...data } = next
      current.users = users
      if (session) {
        // A handle is claimed once: every later save keeps the stored one.
        const claimed = current.data[session]?.acct.username
        if (claimed) data.acct = { ...data.acct, username: claimed }
        current.data[session] = storedUserData(data)
        const at = new Date().toISOString()
        markSaved(current, session, at)
        saveStore(current)
        setSync({ state: 'saving', at })
        queuePush(session, current.data[session], at, (result) => {
          // The cloud holds a later save: take it instead of losing the race.
          if (result === 'stale') void reconcile(session)
          setSync({ state: result === 'saved' ? 'saved' : 'failed', at })
        })
        return
      }
      saveStore(current)
    },
    [reconcile, session],
  )

  const update = useCallback(
    (mutate: (draft: AppState) => void) => {
      setState((prev) => {
        const next: AppState = structuredClone(prev)
        mutate(next)
        persist(next)
        return next
      })
    },
    [persist],
  )

  const applySitterTicks = useCallback(
    (ticks: SitterTick[]) => {
      if (ticks.length === 0) return
      setState((prev) => {
        const next: AppState = structuredClone(prev)
        if (!mergeSitterTicks(next, ticks)) return prev
        persist(next)
        return next
      })
    },
    [persist],
  )

  const createUser = useCallback((credential: Credential) => {
    const current = store.current as Stored
    current.users.push(credential)
    // The pre-account data set, if any, belongs to the first account created.
    const seed = Object.keys(current.data).length === 0 ? current.carry : undefined
    const data = normalizeUserData(seed ?? DEFAULT_USER_DATA)
    data.acct = {
      ...data.acct,
      owner: data.acct.owner || credential.name,
      email: data.acct.email || credential.email,
    }
    current.data[credential.email] = storedUserData(data)
    current.carry = undefined
    saveStore(current)
    writeSession(credential.email)
    setSession(credential.email)
    setState({ users: [...current.users], ...data })
  }, [])

  const signIn = useCallback((email: string, credential?: { salt: string; hash: string }) => {
    const current = store.current as Stored
    if (credential) {
      current.users = current.users.map((user) =>
        user.email === email ? { ...user, ...credential } : user,
      )
      saveStore(current)
    }
    writeSession(email)
    setSession(email)
    setState({ users: [...current.users], ...normalizeUserData(current.data[email]) })
  }, [])

  const signOut = useCallback(() => {
    writeSession(null)
    clearCloudSession()
    setSession(null)
    setState({ users: [...(store.current as Stored).users], ...normalizeUserData(DEFAULT_USER_DATA) })
    forgetOwner()
    void cloudSignOut()
  }, [])

  const resetAccountOnline = useCallback(async (): Promise<boolean> => {
    if (!session) return false
    const current = store.current as Stored
    const mine = current.data[session]
    const blank = normalizeUserData(DEFAULT_USER_DATA)
    // Keep the owner's name, email and permanent handle; blank everything else.
    blank.acct = {
      ...blank.acct,
      owner: mine?.acct.owner ?? '',
      email: mine?.acct.email || session,
      username: mine?.acct.username ?? '',
    }
    const data = storedUserData(blank)
    // A waiting save holds the old copy; drop it before it can go up.
    cancelQueuedPush()
    const at = await resetCloudData(session, data)
    if (!at) {
      // The reset did not happen, so let the last local copy still go up.
      const local = current.data[session]
      const stamp = savedAt(current, session) ?? new Date().toISOString()
      if (local) {
        setSync({ state: 'saving', at: stamp })
        queuePush(session, local, stamp, (result) => {
          if (result === 'stale') void reconcile(session)
          setSync({ state: result === 'saved' ? 'saved' : 'failed', at: stamp })
        })
      }
      return false
    }
    current.data[session] = data
    markSaved(current, session, at)
    saveStore(current)
    setState({ users: [...current.users], ...normalizeUserData(data) })
    setSync({ state: 'saved', at })
    // Friends caches old posts on this device; read the cleared feed again.
    void loadCommunity()
    return true
  }, [reconcile, session])

  const claimUsername = useCallback(
    async (raw: string): Promise<ClaimResult> => {
      const current = store.current as Stored
      const mine = session ? current.data[session] : undefined
      if (!mine) return { ok: false, reason: 'invalid' }
      if (mine.acct.username) return { ok: false, reason: 'locked' }
      const username = normalizeUsername(raw)
      if (!USERNAME_PATTERN.test(username)) return { ok: false, reason: 'invalid' }

      // The account decides, so the same handle cannot be taken on two devices
      // at once. A handle is only worth reserving if the account is reachable.
      const claimed = await claimHandle(username)
      if (claimed === 'failed' || claimed === 'signed-out') return { ok: false, reason: 'offline' }
      if (claimed !== 'claimed') return { ok: false, reason: claimed }

      update((draft) => {
        draft.acct.username = username
      })
      return { ok: true, username }
    },
    [session, update],
  )

  const switchPet = useCallback(
    (id: string) => {
      update((draft) => {
        loadPet(draft, id)
      })
    },
    [update],
  )

  const addPet = useCallback(() => {
    update((draft) => {
      let number = draft.pets.length + 1
      while (draft.pets.some((slot) => slot.id === 'pet-' + number)) number++
      const id = 'pet-' + number
      draft.pets.push(emptyPetSlot(id))
      loadPet(draft, id)
    })
  }, [update])

  // A save made in the last second of a visit still reaches the cloud.
  useEffect(() => {
    const send = () => void flushPush()
    window.addEventListener('pagehide', send)
    return () => window.removeEventListener('pagehide', send)
  }, [])

  useEffect(() => {
    const theme = state.acct.theme
    if (theme === 'auto') document.documentElement.removeAttribute('data-theme')
    else document.documentElement.setAttribute('data-theme', theme)
  }, [state.acct.theme])

  const value = useMemo<PetStore>(
    () => ({
      state,
      session,
      sync,
      update,
      applySitterTicks,
      createUser,
      signIn,
      signOut,
      resetAccountOnline,
      openCloud,
      claimUsername,
      switchPet,
      addPet,
    }),
    [
      state,
      session,
      sync,
      update,
      applySitterTicks,
      createUser,
      signIn,
      signOut,
      resetAccountOnline,
      openCloud,
      claimUsername,
      switchPet,
      addPet,
    ],
  )

  return <PetContext.Provider value={value}>{children}</PetContext.Provider>
}

export function usePet(): PetStore {
  const store = useContext(PetContext)
  if (!store) throw new Error('usePet must be used inside a PetProvider')
  return store
}
