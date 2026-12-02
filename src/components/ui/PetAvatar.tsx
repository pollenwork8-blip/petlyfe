import type { Pet } from '../../types'

type PetAvatarProps = { pet: Pet; className?: string }

/**
 * The profile photo, or the pet's initial while there is no photo. No stand-in
 * pet icon: an outlined dog drawing in the photo frame read as a logo rather
 * than a missing picture, and it was shown for every kind of pet.
 */
export function PetAvatar({ pet, className }: PetAvatarProps) {
  const initial = pet.name.trim().charAt(0).toUpperCase()
  return (
    <div className={className ? `av ${className}` : 'av'}>
      {pet.photo ? (
        <img src={pet.photo.data} alt={pet.name + ' photo'} decoding="async" />
      ) : (
        initial && (
          <span className="av-initial" aria-hidden="true">
            {initial}
          </span>
        )
      )}
    </div>
  )
}
