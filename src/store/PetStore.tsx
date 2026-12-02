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
import { readSession, writeSession } from '../lib/auth'
import { normalizeUsername, USERNAME_PATTERN } from '../lib/username'
import {
  DEFAULT_USER_DATA,
  emptyPetSlot,
  loadPet,
  loadStore,
  normalizeUserData,
  saveStore,
  storedUserData,
  type Stored,
} from '../lib/storage'

type ClaimResult =
  | { ok: true; username: string }
  | { ok: false; reason: 'invalid' | 'taken' | 'locked' }

type PetStore = {
  state: AppState
  session: string | null
  update: (mutate: (draft: AppState) => void) => void
  createUser: (credential: Credential) => void
  signIn: (email: string) => void
  signOut: () => void
  setPassword: (email: string, salt: string, hash: string) => void
  /** Pet Friends handles are claimed once; there is no release or edit. */
  claimUsername: (username: string) => ClaimResult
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
      }
      saveStore(current)
    },
    [session],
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

  const signIn = useCallback((email: string) => {
    const current = store.current as Stored
    writeSession(email)
    setSession(email)
    setState({ users: [...current.users], ...normalizeUserData(current.data[email]) })
  }, [])

  const signOut = useCallback(() => {
    writeSession(null)
    setSession(null)
    setState({ users: [...(store.current as Stored).users], ...normalizeUserData(DEFAULT_USER_DATA) })
  }, [])

  const claimUsername = useCallback(
    (raw: string): ClaimResult => {
      const current = store.current as Stored
      const mine = session ? current.data[session] : undefined
      if (!mine) return { ok: false, reason: 'invalid' }
      if (mine.acct.username) return { ok: false, reason: 'locked' }
      const username = normalizeUsername(raw)
      if (!USERNAME_PATTERN.test(username)) return { ok: false, reason: 'invalid' }
      const taken = Object.entries(current.data).some(
        ([email, data]) => email !== session && data.acct.username === username,
      )
      if (taken) return { ok: false, reason: 'taken' }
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

  const setPassword = useCallback((email: string, salt: string, hash: string) => {
    const current = store.current as Stored
    current.users = current.users.map((user) =>
      user.email === email ? { ...user, salt, hash } : user,
    )
    saveStore(current)
    setState((prev) => ({ ...prev, users: [...current.users] }))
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
      update,
      createUser,
      signIn,
      signOut,
      setPassword,
      claimUsername,
      switchPet,
      addPet,
    }),
    [
      state,
      session,
      update,
      createUser,
      signIn,
      signOut,
      setPassword,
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
