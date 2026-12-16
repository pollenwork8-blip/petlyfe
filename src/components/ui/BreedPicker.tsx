import { useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import type { BreedGroup } from '../../lib/breeds'

type BreedPickerProps = {
  /** The form field the chosen breed is saved under; the value is the breed name. */
  name: string
  defaultValue: string
  groups: BreedGroup[]
  placeholder?: string
  /** Runs when the chosen or typed breed changes, for forms that keep state. */
  onChange?: (breed: string) => void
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
  onChange,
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

  /** Keep a breed without closing the list, so a touch that never fires a
   * click still saves the breed that was under the finger. */
  const apply = (breed: string) => {
    typedIn.current = false
    setChosen(breed)
    setPending(breed)
    setQuery(breed)
    onChange?.(breed)
  }

  const choose = (breed: string) => {
    apply(breed)
    setOpen(false)
  }

  // Where the finger went down, so a drag that scrolls the list is never read
  // as a pick. The value is kept on release, not on press, for that reason.
  const pressed = useRef<{ x: number; y: number } | null>(null)
  // Set once a press turns into a drag. The click that follows a scroll is then
  // ignored too, so a scroll can never end on the row it started on.
  const dragged = useRef(false)

  const pressOption = (event: ReactPointerEvent<HTMLButtonElement>) => {
    event.preventDefault()
    pressed.current = { x: event.clientX, y: event.clientY }
    dragged.current = false
  }

  const moveOption = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const start = pressed.current
    if (start && Math.hypot(event.clientX - start.x, event.clientY - start.y) > 8) {
      dragged.current = true
    }
  }

  const releaseOption = (breed: string) => (event: ReactPointerEvent<HTMLButtonElement>) => {
    const start = pressed.current
    pressed.current = null
    if (!start || dragged.current) return
    // More than a thumb's wobble means the list was being scrolled.
    if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > 8) return
    apply(breed)
  }

  /** A press that scrolled the list must not also pick on the click that follows. */
  const clickOption = (breed: string) => () => {
    if (dragged.current) {
      dragged.current = false
      return
    }
    choose(breed)
  }

  /** Leaving the field: settle on what it shows before the form is submitted. */
  const settle = () => {
    const keep = typedIn.current ? keepFor(query) : chosen
    setChosen(keep)
    setPending(keep)
    setQuery(keep)
    onChange?.(keep)
  }

  // Escape steps back out without keeping what was typed.
  const cancel = () => {
    typedIn.current = false
    setPending(chosen)
    setQuery(chosen)
    onChange?.(chosen)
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
          const next = keepFor(text)
          setPending(next)
          onChange?.(next)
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
          // Enter never guesses. It keeps the breed that was typed exactly, or
          // the only breed the text narrows to; anything looser stays a list for
          // the user to pick from, so Enter cannot save a different breed (or
          // submit the form with part of a name).
          if (event.key === 'Enter') {
            event.preventDefault()
            const only = results.length === 1 && results[0].breeds.length === 1 ? results[0].breeds[0] : ''
            const pick = exactOf(query.trim()) ?? only
            if (pick) choose(pick)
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
                // The release keeps the breed, because a phone can drop the click
                // when the keyboard closes on the same tap. A scroll is skipped.
                onPointerDown={pressOption}
                onPointerMove={moveOption}
                onPointerUp={releaseOption(query.trim())}
                onPointerCancel={() => (pressed.current = null)}
                onClick={clickOption(query.trim())}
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
                  onPointerDown={pressOption}
                  onPointerMove={moveOption}
                  onPointerUp={releaseOption(breed)}
                  onPointerCancel={() => (pressed.current = null)}
                  onClick={clickOption(breed)}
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
