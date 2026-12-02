import type { AppState, UserData } from '../types'
import { foldPet, normalizeUserData } from './storage'

export const BACKUP_APP = 'petlyfe'
export const BACKUP_VERSION = 1

export type RestoredBackup = {
  data: UserData
  /** ISO timestamp of the export, when the file carries one. */
  exported: string
}

/** Everything that belongs to the account, minus the sign-in credentials. */
export function backupText(state: AppState): string {
  // The active pet's fields are copied into its slot first, so a backup taken
  // between saves still holds the latest names and history.
  const data: UserData = { ...state, pets: state.pets.map((slot) => ({ ...slot })) }
  delete (data as { users?: unknown }).users
  foldPet(data)
  return JSON.stringify(
    { app: BACKUP_APP, v: BACKUP_VERSION, exported: new Date().toISOString(), data },
    null,
    2,
  )
}

/**
 * A backup is accepted only when it names PetLyfe and its version, and its data
 * goes through the same normaliser a stored account does, so a hand-edited or
 * older file fills in defaults instead of half-loading.
 */
export function parseBackup(text: string): RestoredBackup | null {
  try {
    const parsed = JSON.parse(text) as {
      app?: unknown
      v?: unknown
      exported?: unknown
      data?: unknown
    }
    if (parsed.app !== BACKUP_APP || parsed.v !== BACKUP_VERSION) return null
    if (!parsed.data || typeof parsed.data !== 'object') return null
    return {
      data: normalizeUserData(parsed.data),
      exported: typeof parsed.exported === 'string' ? parsed.exported : '',
    }
  } catch {
    return null
  }
}
