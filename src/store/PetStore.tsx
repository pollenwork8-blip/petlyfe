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
  changeHandle,
  claimHandle,
  fetchHandle,
  flushPush,
  forgetOwner,
  pullData,
  pushData,
  queuePush,
  resetCloudData,
  type CloudCopy,
} from '../lib/cloud'
import { loadCommunity, renameMember } from '../lib/community'
import { today } from '../lib/format'
import { refreshPlan, usePlan } from '../lib/plus'
import { mergeSitterTicks, type SitterTick } from '../lib/sitter'
import { normalizeUsername, USERNAME_PATTERN } from '../lib/username'
import {
  DEFAULT_USER_DATA,
  emptyPetSlot,
  loadPet,
  loadStore,
  markSaved,
  markSynced,
  normalizeUserData,
  saveStore,
  savedAt,
  storedUserData,
  syncedAt,
  type Stored,
  type StoredUserData,
} from '../lib/storage'

type ClaimResult =
  | { ok: true; username: string; restored?: boolean }
  | { ok: false; reason: 'invalid' | 'taken' | 'locked' | 'offline' }

type RenameResult =
  | { ok: true; username: string }
  | { ok: false; reason: 'invalid' | 'taken' | 'offline' | 'missing' }

/**
 * How the newest save stands with the account: still going up, in the account,
 * or stayed on this phone because the write did not go through.
 */
export type CloudSync = { state: 'saved' | 'saving' | 'failed'; at: string | null }

/** One copy's facts, shown when the user has to pick between two copies. */
export type CopySummary = {
  savedAt: string
  pet: string
  pets: number
  records: number
  files: number
}

/** Both copies hold data and Care needs the user to pick which one to keep. */
export type CloudConflict = {
  cloud: CopySummary
  local: CopySummary
}

/**
 * A copy holds something a person typed or added. A fresh sign-in on a new
 * phone is blank and can take the cloud copy without asking.
 */
function hasContent(data: StoredUserData): boolean {
  const full = normalizeUserData(data)
  return full.pets.some(
    (slot) =>
      Boolean(
        slot.pet.name.trim() ||
          slot.pet.birthday ||
          slot.pet.breed?.trim() ||
          slot.pet.microchip?.trim() ||
          slot.vax.length ||
          slot.rec.length ||
          slot.visits.length ||
          slot.appts.length ||
          slot.reminders.length ||
          slot.claims.length ||
          slot.files.length ||
          slot.log.length ||
          slot.week.length ||
          Object.keys(slot.lost ?? {}).length,
      ),
  )
}

/** Short facts for the two-copy choice sheet. */
function summaryOf(data: StoredUserData, at: string): CopySummary {
  const full = normalizeUserData(data)
  const names = full.pets.map((slot) => slot.pet.name.trim()).filter(Boolean)
  const records = full.pets.reduce(
    (count, slot) =>
      count +
      slot.vax.length +
      slot.rec.length +
      slot.visits.length +
      slot.appts.length +
      slot.reminders.length +
      slot.claims.length +
      slot.log.length,
    0,
  )
  const files = full.pets.reduce((count, slot) => count + slot.files.length, 0)
  return {
    savedAt: at,
    pet: names[0] ?? 'No pet name',
    pets: full.pets.length,
    records,
    files,
  }
}

type PetStore = {
  state: AppState
  session: string | null
  /** Null while no account is open, so the copy is on this phone only. */
  sync: CloudSync | null
  /** Set when the phone and the cloud hold different copies of the account. */
  conflict: CloudConflict | null
  /** Pick which copy survives; the other one is replaced. */
  resolveConflict: (choice: 'cloud' | 'phone') => Promise<'done' | 'failed' | 'changed'>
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
  /** Reserve the first Pet Friends handle at the account. */
  claimUsername: (username: string) => Promise<ClaimResult>
  /** Change the Pet Friends handle at the account; old posts follow the new one. */
  changeUsername: (username: string) => Promise<RenameResult>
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
  /** The two-copy choice sheet, and the cloud copy it is about. */
  const [conflict, setConflict] = useState<CloudConflict | null>(null)
  const conflictRef = useRef<{ email: string; cloud: CloudCopy } | null>(null)
  // Saves go up only after reconcile has checked the cloud copy, so a phone
  // that has never synced cannot overwrite older cloud records before the
  // check or the user's choice.
  const cloudReady = useRef(false)

  // Cloud saving is part of PetLyfe Care. Without Care, every change stays on
  // this phone. Read the plan again when the signed-in account changes.
  const plan = usePlan()
  const careOn = plan.ready && plan.active
  useEffect(() => {
    void refreshPlan()
  }, [session])

  /** Take the cloud copy as this device's copy, stamps and all. */
  const adopt = useCallback((current: Stored, email: string, copy: CloudCopy) => {
    current.data[email] = copy.data
    markSaved(current, email, copy.savedAt)
    markSynced(current, email, copy.savedAt)
    saveStore(current)
    if (readSession() === email) {
      setState({ users: [...current.users], ...normalizeUserData(copy.data) })
    }
  }, [])

  /**
   * Bring this phone and the cloud into step. The cloud copy this phone last
   * synced with is the base: new edits are safe to send only when that cloud
   * copy has not moved on. A phone that never synced this account, or a phone
   * and cloud that both changed, asks before either copy replaces the other.
   */
  const reconcile = useCallback(
    async (email: string) => {
      forgetOwner()
      cloudReady.current = false

      for (let round = 0; round < 4; round++) {
        const current = store.current as Stored
        const startedAt = savedAt(current, email)
        const cloud = await pullData()
        const now = store.current as Stored
        // Local changed while the cloud was being read: read again so the
        // decision uses the newest copy.
        if (savedAt(now, email) !== startedAt) continue

        const localAt = savedAt(now, email)
        const base = syncedAt(now, email)
        const localData = now.data[email]

        const done = (at: string) => {
          setSync({ state: 'saved', at })
          cloudReady.current = true
        }

        const takeCloud = (copy: CloudCopy) => {
          adopt(now, email, copy)
          done(copy.savedAt)
        }

        const ask = (copy: CloudCopy) => {
          conflictRef.current = { email, cloud: copy }
          cancelQueuedPush()
          setConflict({
            cloud: summaryOf(copy.data, copy.savedAt),
            local: summaryOf(
              localData ?? storedUserData(normalizeUserData(DEFAULT_USER_DATA)),
              localAt ?? new Date().toISOString(),
            ),
          })
          setSync(null)
        }

        if (!cloud) {
          // No cloud copy yet: this phone starts the account in the cloud.
          if (!localData) {
            done(localAt ?? new Date().toISOString())
            return
          }
          let at = localAt
          if (!at) {
            at = new Date().toISOString()
            markSaved(now, email, at)
            saveStore(now)
          }
          setSync({ state: 'saving', at })
          const result = await pushData(email, localData, at)
          if (savedAt(store.current as Stored, email) !== at) continue
          if (result === 'stale') continue
          if (result === 'saved') {
            markSynced(now, email, at)
            saveStore(now)
            done(at)
            return
          }
          setSync({ state: 'failed', at })
          cloudReady.current = true
          return
        }

        const cloudMs = new Date(cloud.savedAt).getTime()
        const localMs = localAt ? new Date(localAt).getTime() : 0

        // Same stamp, or nothing saved on this phone yet: keep the cloud copy.
        if (!localAt || localAt === cloud.savedAt) {
          takeCloud(cloud)
          return
        }

        // This phone was in step with the cloud, and the cloud has not moved.
        if (base && base === cloud.savedAt) {
          if (localMs > cloudMs) {
            setSync({ state: 'saving', at: localAt })
            const result = await pushData(email, localData as StoredUserData, localAt)
            if (savedAt(store.current as Stored, email) !== localAt) continue
            if (result === 'stale') continue
            if (result === 'saved') {
              markSynced(now, email, localAt)
              saveStore(now)
              done(localAt)
              return
            }
            setSync({ state: 'failed', at: localAt })
            cloudReady.current = true
            return
          }
          ask(cloud)
          return
        }

        // Only the cloud changed since this phone last synced: take it.
        if (base && localAt === base) {
          takeCloud(cloud)
          return
        }

        // A phone that never synced and holds no records yet takes the cloud.
        if (!base && !hasContent(localData as StoredUserData)) {
          takeCloud(cloud)
          return
        }

        // This phone has its own edits and may not share the cloud history.
        // Ask before either copy replaces the other.
        ask(cloud)
        return
      }

      // Local kept changing during each read. Keep it on the phone for now;
      // the next save or reload will try again.
      setSync({ state: 'failed', at: savedAt(store.current as Stored, email) })
    },
    [adopt],
  )

  // A reload asks the cloud first, so a later save from another device is what
  // the screens open with rather than being overwritten by this older copy.
  // Only PetLyfe Care accounts sync; everyone else keeps a local copy.
  useEffect(() => {
    conflictRef.current = null
    setConflict(null)
    cloudReady.current = false
    setSync(null)
    if (!session) return
    if (!careOn) {
      cancelQueuedPush()
      return
    }
    void reconcile(session)
  }, [reconcile, session, careOn])

  // The sync note shows only while Care is on and the cloud is in step.
  useEffect(() => {
    if (!session || !careOn) setSync(null)
  }, [session, careOn])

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
        // A saved handle stays unless a change replaced it: an empty or invalid
        // username in the new state must never wipe the one this device holds.
        const kept = current.data[session]?.acct.username
        if (kept && !data.acct.username) data.acct = { ...data.acct, username: kept }
        current.data[session] = storedUserData(data)
        const at = new Date().toISOString()
        markSaved(current, session, at)
        saveStore(current)
        // Without Care, before the cloud check, or while a two-copy choice is
        // open, the save stops on this phone. The time stamp still records when
        // this copy changed, so Care can compare it with the cloud.
        if (!careOn || !cloudReady.current || conflictRef.current) return
        setSync({ state: 'saving', at })
        queuePush(session, current.data[session], at, (result) => {
          // The cloud holds a later save: take it instead of losing the race.
          if (result === 'stale') void reconcile(session)
          if (result === 'saved') {
            const latest = store.current as Stored
            const known = syncedAt(latest, session)
            // Keep the later baseline if two saves finish out of order.
            if (!known || new Date(at).getTime() >= new Date(known).getTime()) {
              markSynced(latest, session, at)
              saveStore(latest)
            }
          }
          setSync({ state: result === 'saved' ? 'saved' : 'failed', at })
        })
        return
      }
      saveStore(current)
    },
    [reconcile, session, careOn],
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
      if (local && careOn) {
        setSync({ state: 'saving', at: stamp })
        queuePush(session, local, stamp, (result) => {
          if (result === 'stale') void reconcile(session)
          if (result === 'saved') {
            markSynced(current, session, stamp)
            saveStore(current)
          }
          setSync({ state: result === 'saved' ? 'saved' : 'failed', at: stamp })
        })
      }
      return false
    }
    current.data[session] = data
    markSaved(current, session, at)
    markSynced(current, session, at)
    saveStore(current)
    setState({ users: [...current.users], ...normalizeUserData(data) })
    setSync(careOn ? { state: 'saved', at } : null)
    // Friends caches old posts on this device; read the cleared feed again.
    void loadCommunity()
    return true
  }, [reconcile, session, careOn])

  /** Keep the copy the user picked and put the cloud back in step. */
  const resolveConflict = useCallback(
    async (choice: 'cloud' | 'phone'): Promise<'done' | 'failed' | 'changed'> => {
      const pending = conflictRef.current
      if (!pending) return 'done'
      const current = store.current as Stored
      const { email, cloud } = pending

      if (choice === 'cloud') {
        cancelQueuedPush()
        adopt(current, email, cloud)
        conflictRef.current = null
        setConflict(null)
        setSync({ state: 'saved', at: cloud.savedAt })
        cloudReady.current = true
        return 'done'
      }

      // Keep this phone's copy: send it up as the new cloud copy.
      const local = current.data[email]
      if (!local) {
        cancelQueuedPush()
        adopt(current, email, cloud)
        conflictRef.current = null
        setConflict(null)
        setSync({ state: 'saved', at: cloud.savedAt })
        cloudReady.current = true
        return 'done'
      }
      const localAt = savedAt(current, email)
      const at = localAt ?? new Date().toISOString()
      if (!localAt) {
        markSaved(current, email, at)
        saveStore(current)
      }
      setSync({ state: 'saving', at })
      const result = await pushData(email, local, at)
      if (result === 'stale') {
        // Another device wrote first. Read the cloud copy again and ask anew.
        conflictRef.current = null
        setConflict(null)
        await reconcile(email)
        return 'changed'
      }
      if (result === 'failed') {
        setSync({ state: 'failed', at })
        return 'failed'
      }
      conflictRef.current = null
      setConflict(null)
      markSynced(current, email, at)
      saveStore(current)
      cloudReady.current = true
      setSync({ state: 'saved', at })
      // An edit that landed during the upload still needs to go up.
      if (savedAt(store.current as Stored, email) !== at) {
        await reconcile(email)
      }
      return 'done'
    },
    [adopt, reconcile],
  )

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
      if (claimed === 'locked') {
        // This account already owns a handle, but this device has no copy of
        // it (for example a new phone without Care). Read it from the account
        // and keep it here instead of leaving the person stuck.
        const existing = await fetchHandle()
        if (!existing) return { ok: false, reason: 'locked' }
        update((draft) => {
          draft.acct.username = existing
        })
        return { ok: true, username: existing, restored: true }
      }
      if (claimed !== 'claimed') return { ok: false, reason: claimed }

      update((draft) => {
        draft.acct.username = username
      })
      return { ok: true, username }
    },
    [session, update],
  )

  const changeUsername = useCallback(
    async (raw: string): Promise<RenameResult> => {
      const current = store.current as Stored
      const mine = session ? current.data[session] : undefined
      if (!mine) return { ok: false, reason: 'invalid' }
      if (!mine.acct.username) return { ok: false, reason: 'missing' }
      const username = normalizeUsername(raw)
      if (!USERNAME_PATTERN.test(username)) return { ok: false, reason: 'invalid' }
      if (username === mine.acct.username) return { ok: true, username }

      // The account decides, so nobody else can hold the new handle at the same
      // time, and the old username is freed for others in the same step.
      const changed = await changeHandle(username)
      if (changed === 'failed' || changed === 'signed-out') return { ok: false, reason: 'offline' }
      if (changed === 'missing') return { ok: false, reason: 'missing' }
      if (changed !== 'changed') return { ok: false, reason: changed }

      update((draft) => {
        draft.acct.username = username
      })
      // Past posts, comments and group memberships follow the new handle.
      renameMember(username)
      return { ok: true, username }
    },
    [session, update],
  )

  // A handle stays on the account. Without Care there is no cloud copy to bring
  // it back, so a new device reads its handle from the account and keeps it on
  // this phone. With Care, cloud sync already brings the handle back.
  useEffect(() => {
    if (!session || !plan.ready || plan.active || state.acct.username) return
    let live = true
    void fetchHandle().then((existing) => {
      if (!live || !existing) return
      update((draft) => {
        if (!draft.acct.username) draft.acct.username = existing
      })
    })
    return () => {
      live = false
    }
  }, [session, plan.ready, plan.active, state.acct.username, update])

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
      conflict,
      resolveConflict,
      update,
      applySitterTicks,
      createUser,
      signIn,
      signOut,
      resetAccountOnline,
      openCloud,
      claimUsername,
      changeUsername,
      switchPet,
      addPet,
    }),
    [
      state,
      session,
      sync,
      conflict,
      resolveConflict,
      update,
      applySitterTicks,
      createUser,
      signIn,
      signOut,
      resetAccountOnline,
      openCloud,
      claimUsername,
      changeUsername,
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
