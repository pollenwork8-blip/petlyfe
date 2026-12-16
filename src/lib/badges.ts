import type { AppState } from '../types'
import type { IconName } from './icons'

export type CareBadge = {
  id: string
  title: string
  hint: string
  icon: IconName
  earned: boolean
}

/**
 * Pet Care Passport badges. Each one comes from a real record on this phone,
 * so every owner gets them for free. No points and no spending.
 */
export function careBadges(state: AppState): CareBadge[] {
  return [
    {
      id: 'care-log',
      title: 'First care log',
      hint: 'Log a care task',
      icon: 'paw',
      earned: state.log.length > 0,
    },
    {
      id: 'vaccine',
      title: 'First vaccine',
      hint: 'Add a vaccine',
      icon: 'shield',
      earned: state.vax.length > 0,
    },
    {
      id: 'microchip',
      title: 'Microchip added',
      hint: 'Add a microchip number',
      icon: 'search',
      earned: Boolean(state.pet.microchip?.trim()),
    },
    {
      id: 'document',
      title: 'First document',
      hint: 'Add a pet file',
      icon: 'clip',
      earned: state.files.length > 0,
    },
    {
      id: 'claim',
      title: 'Claim packet ready',
      hint: 'Finish a claim packet',
      icon: 'check',
      earned: state.claims.some((claim) => claim.status === 'ready'),
    },
    {
      id: 'sitter',
      title: 'Sitter link set up',
      hint: 'Make a sitter link',
      icon: 'users',
      earned: Boolean(state.pet.sitterLinkMade),
    },
  ]
}
