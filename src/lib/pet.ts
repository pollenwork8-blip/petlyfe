import type { Pet } from '../types'

/** A profile counts as started once it has a name; the rest can fill in later. */
export const hasPetProfile = (pet: Pet): boolean => Boolean(pet.name.trim())

/** Pet name for sentences and messages, with a readable fallback. */
export const petName = (pet: Pet): string => pet.name.trim() || 'your pet'
