import type { Address } from '../types'

export const EMPTY_ADDRESS: Address = {
  street: '',
  suburb: '',
  city: '',
  province: '',
  postal: '',
}

const key = (value: string): string => value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

/**
 * The parts a neighbour, a courier or the ID card needs, in one line. Parts that
 * repeat something the street line already says are left out, so a migrated
 * "14 Elm Street, Bryanston" does not become "…, Bryanston, Bryanston".
 */
export const formatAddress = (address: Address): string => {
  const street = key(address.street)
  return [address.street, address.suburb, address.city, address.province, address.postal]
    .map((part) => part.trim())
    .filter((part, index) => {
      if (!part) return false
      if (index === 0 || !street) return true
      return !(' ' + street + ' ').includes(' ' + key(part) + ' ')
    })
    .join(', ')
}
