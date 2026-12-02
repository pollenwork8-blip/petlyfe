/** The picker offers dogs and cats only; older profiles may still carry another type. */
export const PET_TYPES: { value: PetType; label: string }[] = [
  { value: 'dog', label: 'Dog' },
  { value: 'cat', label: 'Cat' },
]

export type PetType = 'dog' | 'cat' | 'rabbit' | 'hamster' | 'parrot' | 'horse'

/** Pets saved before the icon picker stored an emoji in this field. */
const LEGACY: Record<string, PetType> = {
  '🐶': 'dog',
  '🐕': 'dog',
  '🐱': 'cat',
  '🐈': 'cat',
  '🐰': 'rabbit',
  '🐇': 'rabbit',
  '🐹': 'hamster',
  '🦜': 'parrot',
  '🐦': 'parrot',
  '🐴': 'horse',
  '🐎': 'horse',
}

/** Types that saved profiles may still carry, even though the picker no longer offers them. */
const KNOWN: PetType[] = ['dog', 'cat', 'rabbit', 'hamster', 'parrot', 'horse']

export function petTypeOf(value: string | undefined): PetType {
  const type = (value ?? '') as PetType
  return KNOWN.includes(type) ? type : (LEGACY[value ?? ''] ?? 'dog')
}
