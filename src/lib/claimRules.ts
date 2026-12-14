import type { Claim, ClaimItemId, ClaimVisitType, Pet } from '../types'
import { dleft, today } from './format'

/**
 * The claim rules live in this one list, so a new insurer rule is a new entry
 * here and no screen has to change. Each rule says when it is needed, and how
 * the owner proves it: a file, or details they type in.
 */
export type ClaimRule = {
  id: ClaimItemId
  label: string
  helper: string
  kind: 'file' | 'input'
  /** True when the insurer needs this item for this claim. */
  required: (claim: Claim) => boolean
  /** True when the insurer often asks for it, but the claim can go without. */
  recommended?: (claim: Claim) => boolean
}

export const CLAIM_VISIT_TYPES: ClaimVisitType[] = [
  'Accident',
  'Illness',
  'Routine / Wellness',
  'Surgery / Hospitalisation',
  'Specialist / Imaging',
]

/** Visits that need the vet's own notes. */
const NOTES_TYPES: ClaimVisitType[] = ['Accident', 'Illness', 'Surgery / Hospitalisation']

/** Visits that need approval before the treatment. */
const PREAUTH_TYPES: ClaimVisitType[] = ['Surgery / Hospitalisation', 'Specialist / Imaging']

/** The days an insurer usually allows to submit, counted from the treatment date. */
export const CLAIM_WINDOW = 90

/** The amount above which insurers often ask for the full history. */
export const HISTORY_LIMIT = 3000

export const CLAIM_RULES: ClaimRule[] = [
  {
    id: 'invoice',
    label: 'Itemized veterinary invoice',
    helper: 'Must show line-by-line charges, not just a card machine slip.',
    kind: 'file',
    required: () => true,
  },
  {
    id: 'payment',
    label: 'Proof of payment / receipt',
    helper: 'Receipt or EFT confirmation showing a zero balance.',
    kind: 'file',
    required: (claim) => claim.paidBy === 'owner',
  },
  {
    id: 'notes',
    label: 'Veterinary clinical / SOAP notes',
    helper: "Vet's examination findings, diagnosis, and treatment notes.",
    kind: 'file',
    required: (claim) => NOTES_TYPES.includes(claim.visitType),
  },
  {
    id: 'details',
    label: 'Treating vet & practice details',
    helper: "The practice name and the vet's SAVC registration number.",
    kind: 'input',
    required: () => true,
  },
  {
    id: 'preauth',
    label: 'Pre-authorisation reference number',
    helper: 'Approval insurers give before surgery, scans or a specialist visit.',
    kind: 'input',
    required: (claim) => PREAUTH_TYPES.includes(claim.visitType),
  },
  {
    id: 'approval',
    label: 'Pre-authorisation approval letter',
    helper: 'The letter or email the insurer sent when it approved the work.',
    kind: 'file',
    required: (claim) => PREAUTH_TYPES.includes(claim.visitType),
  },
  {
    id: 'history',
    label: 'Full historical medical records',
    helper: 'Often requested for high-value or first-time claims.',
    kind: 'file',
    required: () => false,
    recommended: (claim) => amountOf(claim) > HISTORY_LIMIT,
  },
  {
    id: 'prescription',
    label: 'Signed prescription / dispensing label',
    helper: 'Shows the medicine, the dose and who prescribed it.',
    kind: 'file',
    required: (claim) => claim.meds,
  },
]

/** The amount typed in, as a number. A blank or odd value counts as zero. */
export function amountOf(claim: Claim): number {
  const value = Number(String(claim.amount).replace(/[^0-9.]/g, ''))
  return Number.isFinite(value) ? value : 0
}

/** True when the owner has everything this rule asks for. */
export function ruleReady(claim: Claim, rule: ClaimRule): boolean {
  if (rule.kind === 'input') {
    if (rule.id === 'details') return Boolean(claim.practice.trim() && claim.vetReg.trim())
    if (rule.id === 'preauth') return Boolean(claim.preauth.trim())
    return true
  }
  return Boolean(claim.itemFiles[rule.id])
}

/** Every rule that shows on this claim: the required ones and the recommended ones. */
export function activeRules(claim: Claim): ClaimRule[] {
  return CLAIM_RULES.filter((rule) => rule.required(claim) || rule.recommended?.(claim))
}

export function requiredRules(claim: Claim): ClaimRule[] {
  return CLAIM_RULES.filter((rule) => rule.required(claim))
}

/** The required items the owner still has to add. */
export function missingRules(claim: Claim): ClaimRule[] {
  return requiredRules(claim).filter((rule) => !ruleReady(claim, rule))
}

/** How many required items are ready, out of how many this claim needs. */
export function claimReadiness(claim: Claim): { ready: number; total: number } {
  const rules = requiredRules(claim)
  return { ready: rules.filter((rule) => ruleReady(claim, rule)).length, total: rules.length }
}

/** A new claim starts filled in from the pet, and keeps the insurer last used. */
export function newClaim(id: number, pet: Pet, last?: Claim): Claim {
  return {
    id,
    updated: new Date().toISOString(),
    status: 'draft',
    insurer: pet.insurer ?? last?.insurer ?? '',
    policy: pet.policy ?? last?.policy ?? '',
    treatmentDate: today(),
    symptomDate: '',
    visitType: 'Illness',
    amount: '',
    paidBy: 'owner',
    practice: '',
    vetReg: '',
    preauth: '',
    meds: false,
    window: CLAIM_WINDOW,
    itemFiles: {},
    checked: [],
    tipDismissed: false,
  }
}

/**
 * Days left to send the claim in. Null until a treatment date is saved.
 * A negative number means the insurer's window has closed.
 */
export function claimDaysLeft(claim: Claim): number | null {
  if (!claim.treatmentDate) return null
  const window = claim.window > 0 ? claim.window : CLAIM_WINDOW
  return window + dleft(claim.treatmentDate)
}

/** The last day the claim can be sent in. */
export function claimDueDate(claim: Claim): string | null {
  if (!claim.treatmentDate) return null
  const days = claim.window > 0 ? claim.window : CLAIM_WINDOW
  const due = new Date(claim.treatmentDate + 'T00:00:00')
  due.setDate(due.getDate() + days)
  return due.toISOString().slice(0, 10)
}

/** A short name for the claim in a list: the visit type and the pet's name. */
export function claimTitle(claim: Claim, petName: string): string {
  return claim.visitType + ' · ' + (petName.trim() || 'Pet')
}
