import { useState, type FormEvent } from 'react'
import { USERNAME_HINT } from '../../lib/username'
import { usePet } from '../../store/PetStore'
import { Button } from './Button'
import { Card } from './Card'
import { Note } from './Tag'
import { useToast } from './Toast'

type UsernameFormProps = {
  /** One line that says why the handle is needed. */
  intro?: string
  /** Runs after the account reserves the handle. */
  onClaimed?: (username: string) => void
}

/** Claim the once-only Pet Friends handle, in place, without leaving the screen. */
export function UsernameForm({ intro, onClaimed }: UsernameFormProps) {
  const { claimUsername } = usePet()
  const { notify } = useToast()
  const [draft, setDraft] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [claiming, setClaiming] = useState(false)

  const claim = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setClaiming(true)
    const result = await claimUsername(draft)
    setClaiming(false)
    if (!result.ok) {
      setError(
        result.reason === 'taken'
          ? 'That username is already taken.'
          : result.reason === 'locked'
            ? 'Your username is already set and can’t be changed.'
            : result.reason === 'offline'
              ? 'Connect to the internet to reserve this username on every device.'
              : 'That username isn’t valid — check the rules below.',
      )
      return
    }
    onClaimed?.(result.username)
    notify(
      result.restored
        ? 'Username restored — it can’t be changed'
        : 'Username saved — it can’t be changed',
    )
  }

  return (
    <Card>
      <div className="k">Your Pet Friends username</div>
      {intro && <p className="note">{intro}</p>}
      <form onSubmit={claim}>
        <div className="fb-handle">
          <span>@</span>
          <input
            value={draft}
            onChange={(event) => {
              setDraft(event.target.value.replace(/[^a-zA-Z0-9_]/g, '').slice(0, 20))
              setError(null)
            }}
            placeholder="biscuits_dad"
            aria-label="Pet Friends username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            maxLength={20}
          />
        </div>
        {error && (
          <p className="fb-error" role="alert">
            {error}
          </p>
        )}
        <div style={{ marginTop: 8 }}>
          <Button type="submit" disabled={draft.length < 3 || claiming}>
            {claiming ? 'Reserving…' : `Claim @${draft || 'username'}`}
          </Button>
        </div>
        <Note>{USERNAME_HINT}</Note>
      </form>
    </Card>
  )
}
