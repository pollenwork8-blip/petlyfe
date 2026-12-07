import { useMemo, useRef, useState } from 'react'
import type { BreedGroup } from '../../lib/breeds'

type BreedPickerProps = {
  /** The form field the chosen breed is saved under; the value is the breed name. */
  name: string
  defaultValue: string
  groups: BreedGroup[]
  placeholder?: string
}

/**
 * A search field with a tappable list of breeds. A native select with 200-odd
 * options is a long scroll on a phone, so typing narrows the list and one tap
 * picks; what reaches the form is unchanged — one breed name in `name`.
 *
 * A name that is not in the list (a crossbreed, a rare local breed) can be kept
 * as typed: it is offered above the matches, and typing it and going straight
 * to Save keeps it too. A partial search such as “germ”, which matches listed
 * breeds but is not itself one, never becomes a breed.
 */
export function BreedPicker({
  name,
  defaultValue,
  groups,
  placeholder = 'Search breeds',
}: BreedPickerProps) {
  // The breed last picked or settled on, used when the text is only part of a name.
  const [chosen, setChosen] = useState(defaultValue)
  // What the form would save if it were submitted now.
  const [pending, setPending] = useState(defaultValue)
  const [query, setQuery] = useState(defaultValue)
  const [open, setOpen] = useState(false)
  // The list is sized to the room between the field and the bottom nav, so no
  // row ends up hidden behind it on a short phone.
  const [listMax, setListMax] = useState<number | null>(null)
  const wrap = useRef<HTMLDivElement>(null)
  // The field is cleared when it takes focus, so leaving it again only counts
  // as a change once something has actually been typed.
  const typedIn = useRef(false)

  const needle = query.trim().toLowerCase()
  const results = useMemo(
    () =>
      needle
        ? groups
            .map((group) => ({
              ...group,
              breeds: group.breeds.filter((breed) => breed.toLowerCase().includes(needle)),
            }))
            .filter((group) => group.breeds.length)
        : groups,
    [groups, needle],
  )
  const first = results[0]?.breeds[0]

  const exactOf = (text: string) =>
    groups
      .flatMap((group) => group.breeds)
      .find((breed) => breed.toLowerCase() === text.toLowerCase())

  const matchesListed = (text: string) =>
    groups.some((group) => group.breeds.some((breed) => breed.toLowerCase().includes(text.toLowerCase())))

  /**
   * What Save should store for the text in the field: a listed name in its own
   * spelling, a name that matches nothing as typed, and while the text is only
   * part of a listed name, the breed that was already chosen.
   */
  const keepFor = (text: string): string => {
    const typed = text.trim()
    if (!typed) return ''
    return exactOf(typed) ?? (matchesListed(typed) ? chosen : typed)
  }

  const openList = () => {
    const box = wrap.current?.getBoundingClientRect()
    if (box) {
      const navTop = document.querySelector('nav')?.getBoundingClientRect().top ?? window.innerHeight
      const room = Math.round(navTop - box.bottom - 12)
      setListMax(Math.max(150, Math.min(room, Math.round(window.innerHeight * 0.55))))
    }
    setOpen(true)
  }

  const choose = (breed: string) => {
    typedIn.current = false
    setChosen(breed)
    setPending(breed)
    setQuery(breed)
    setOpen(false)
  }

  /** Leaving the field: settle on what it shows before the form is submitted. */
  const settle = () => {
    const keep = typedIn.current ? keepFor(query) : chosen
    setChosen(keep)
    setPending(keep)
    setQuery(keep)
  }

  // Escape steps back out without keeping what was typed.
  const cancel = () => {
    typedIn.current = false
    setPending(chosen)
    setQuery(chosen)
    setOpen(false)
  }

  return (
    <div className="breed-pick" ref={wrap}>
      <input
        type="search"
        value={query}
        placeholder={placeholder}
        autoComplete="off"
        role="combobox"
        aria-label="Breed"
        aria-expanded={open}
        aria-autocomplete="list"
        onFocus={(event) => {
          openList()
          typedIn.current = false
          // The field starts as a search box, not as the chosen value, so the
          // whole list is one tap away. Closing without a pick puts it back.
          if (query === chosen) setQuery('')
          event.currentTarget.select()
        }}
        onChange={(event) => {
          const text = event.target.value
          typedIn.current = true
          setQuery(text)
          setOpen(true)
          // Kept in step on every keystroke, so a Save that arrives before the
          // field blurs still stores what the field shows.
          setPending(keepFor(text))
        }}
        onBlur={(event) => {
          // Tabbing into the list is still inside the picker; anywhere else settles it.
          if (wrap.current?.contains(event.relatedTarget as Node | null)) return
          settle()
          // Closed a beat later, so the list cannot collapse out from under the
          // tap that took focus away (Save, or another field).
          window.setTimeout(() => {
            if (!wrap.current?.contains(document.activeElement)) setOpen(false)
          }, 0)
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            // Chrome empties a search field on Escape; cancelling is ours to do.
            event.preventDefault()
            cancel()
          }
          const pick = first ?? (needle && !exactOf(needle) ? query.trim() : '')
          if (event.key === 'Enter' && pick) {
            event.preventDefault()
            choose(pick)
          }
        }}
      />
      <input type="hidden" name={name} value={pending} />
      {open && (
        <div
          className="breed-list"
          role="listbox"
          aria-label="Breeds"
          style={listMax ? { maxHeight: listMax } : undefined}
        >
          {needle && !exactOf(needle) && (
            <div>
              <div className="grp">Not in the list</div>
              <button
                type="button"
                role="option"
                aria-selected={query.trim() === chosen}
                // Pressing the list must not blur the field before the tap lands.
                onPointerDown={(event) => event.preventDefault()}
                onClick={() => choose(query.trim())}
              >
                Use “{query.trim()}”
              </button>
            </div>
          )}
          {results.map((group) => (
            <div key={group.label}>
              <div className="grp">{group.label}</div>
              {group.breeds.map((breed) => (
                <button
                  key={breed}
                  type="button"
                  role="option"
                  aria-selected={breed === chosen}
                  onPointerDown={(event) => event.preventDefault()}
                  onClick={() => choose(breed)}
                >
                  {breed}
                </button>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
