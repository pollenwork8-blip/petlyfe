import { petTypeOf } from '../../lib/petTypes'
import { usePet } from '../../store/PetStore'
import { PetIcon } from '../ui/PetIcon'

/**
 * A row of pets on the account. It appears only once a second pet exists so a
 * one-pet household keeps the quiet chrome it had before.
 */
export function PetSwitcher() {
  const { state, switchPet } = usePet()
  if (state.pets.length < 2) return null

  return (
    <div className="pet-switch" role="group" aria-label="Switch pet">
      {state.pets.map((slot) => {
        const on = slot.id === state.active
        return (
          <button
            key={slot.id}
            type="button"
            className={on ? 'pet-chip on' : 'pet-chip'}
            aria-pressed={on}
            onClick={() => switchPet(slot.id)}
          >
            {slot.pet.photo ? (
              <img src={slot.pet.photo.data} alt="" decoding="async" />
            ) : (
              <span className="pet-chip-ic">
                <PetIcon type={petTypeOf(slot.pet.emoji)} size={13} />
              </span>
            )}
            <span>{slot.pet.name.trim() || 'Unnamed pet'}</span>
          </button>
        )
      })}
    </div>
  )
}
