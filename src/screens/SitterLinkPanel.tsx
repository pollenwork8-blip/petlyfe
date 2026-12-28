import { useEffect, useState } from 'react'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { Field, Input, Textarea } from '../components/ui/Field'
import { Note } from '../components/ui/Tag'
import { useToast } from '../components/ui/Toast'
import { wa } from '../lib/format'
import { usePlan } from '../lib/plus'
import {
  activeSitterLink,
  createSitterLink,
  shortDate,
  SITTER_DAYS,
  SITTER_NOTE_MAX,
  SITTER_PHONE_MAX,
  stopSitterLink,
  type SitterLink,
} from '../lib/sitter'
import { usePet } from '../store/PetStore'

type SitterLinkPanelProps = {
  petId: string
  onClose: () => void
  /** Ring the panel while its tip guide is open. */
  highlight?: boolean
  /** Open the PetLyfe Care card in Account. */
  onOpenCare?: () => void
}

/**
 * The owner's panel for one private care link. It makes the link, sends it on
 * WhatsApp or copies it, and stops it at any time.
 */
export function SitterLinkPanel({
  petId,
  onClose,
  highlight = false,
  onOpenCare,
}: SitterLinkPanelProps) {
  const { state, update } = usePet()
  const { notify } = useToast()
  const plan = usePlan()
  const name = state.pet.name.trim()
  const nameText = name || 'your pet'
  const [ready, setReady] = useState(false)
  const [link, setLink] = useState<SitterLink | null>(null)
  const [note, setNote] = useState(state.pet.sitterNote ?? '')
  const [phone, setPhone] = useState(state.acct.phone ?? '')
  const [busy, setBusy] = useState(false)
  const [editing, setEditing] = useState(false)
  const [confirmStop, setConfirmStop] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!plan.ready) return
    // Sitter links live in the cloud and are part of PetLyfe Care.
    if (!plan.active) {
      setLink(null)
      setReady(true)
      return
    }
    let cancelled = false
    void activeSitterLink(petId).then((found) => {
      if (cancelled) return
      setLink(found)
      setReady(true)
      if (found && !state.pet.sitterLinkMade) {
        update((draft) => {
          draft.pet.sitterLinkMade = true
        })
      }
    })
    return () => {
      cancelled = true
    }
  }, [petId, plan.ready, plan.active])

  const create = async () => {
    if (busy) return
    setBusy(true)
    setError('')
    const cleanNote = note.trim().slice(0, SITTER_NOTE_MAX)
    if (cleanNote !== (state.pet.sitterNote ?? '')) {
      update((draft) => {
        draft.pet.sitterNote = cleanNote
      })
    }
    const result = await createSitterLink(state, petId, cleanNote, phone)
    setBusy(false)
    if (!result.ok) {
      setError(
        result.reason === 'signed-out'
          ? 'Sign in to your PetLyfe account to make a sitter link.'
          : 'Could not make the link. Check your connection and try again.',
      )
      return
    }
    setLink(result.link)
    if (!state.pet.sitterLinkMade) {
      update((draft) => {
        draft.pet.sitterLinkMade = true
      })
    }
    setEditing(false)
    notify('Sitter link made')
  }

  const copy = async () => {
    if (!link) return
    try {
      await navigator.clipboard.writeText(link.url)
      notify('Link copied')
    } catch {
      notify('Could not copy. Press and hold the link to copy it.')
    }
  }

  const stop = async () => {
    if (!link || busy) return
    if (!confirmStop) {
      setConfirmStop(true)
      return
    }
    setBusy(true)
    setError('')
    const ok = await stopSitterLink(link.token)
    setBusy(false)
    setConfirmStop(false)
    if (!ok) {
      setError('Could not stop the link. Check your connection and try again.')
      return
    }
    setLink(null)
    setEditing(false)
    notify('Sitter link stopped')
  }

  return (
    <Card className={highlight ? 'sitter-link tip-target' : 'sitter-link'}>
      <div className="row">
        <div className="k">Sitter link</div>
        <Button type="button" variant="ghost" onClick={onClose}>
          Close
        </Button>
      </div>

      {plan.ready && !plan.active ? (
        <>
          <Note>
            Sitter links are part of PetLyfe Care. A sitter link is saved in the cloud and stays in
            step with your weekly plan. Your first 3 months are free.
          </Note>
          {onOpenCare && (
            <div style={{ marginTop: 8 }}>
              <Button type="button" variant="ghost" onClick={onOpenCare}>
                See PetLyfe Care
              </Button>
            </div>
          )}
        </>
      ) : !ready ? (
        <Note>Checking your sitter link…</Note>
      ) : link && !editing ? (
        <>
          <p className="note sitter-link-lead">
            Send this private page to your sitter. Anyone with the link can open it until{' '}
            {shortDate(link.expiresAt)}.
          </p>
          <div className="sitter-link-url">
            <input
              readOnly
              value={link.url}
              aria-label="Sitter link address"
              onFocus={(event) => event.currentTarget.select()}
            />
          </div>
          <div className="sitter-link-actions">
            <a
              className="btn"
              href={wa('Care notes for ' + nameText + ': ' + link.url)}
              target="_blank"
              rel="noopener noreferrer"
            >
              Send on WhatsApp
            </a>
            <Button type="button" variant="ghost" onClick={() => void copy()}>
              Copy link
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setError('')
                setConfirmStop(false)
                setEditing(true)
              }}
            >
              New link
            </Button>
          </div>
          {error && (
            <p className="auth-error" role="alert">
              {error}
            </p>
          )}
          <div className="sitter-link-foot">
            <Button
              type="button"
              variant="ghost"
              style={{ color: 'var(--danger)' }}
              disabled={busy}
              onClick={() => void stop()}
            >
              {confirmStop ? 'Tap again to stop' : 'Stop link'}
            </Button>
            <Note>It stops on {shortDate(link.expiresAt)} even if you forget.</Note>
          </div>
        </>
      ) : (
        <>
          <p className="note sitter-link-lead">
            {link
              ? `Make a new link for ${nameText}’s sitter with the latest care details. The old link keeps working until the new one is saved.`
              : `Send a private page to ${nameText}’s sitter. They do not need PetLyfe. It shows ${nameText}’s profile, care tasks, food, your note, your phone and saved vets. Tasks you add or remove in your weekly plan update on the sitter page by themselves, and your sitter can turn on notifications for those changes. They can tap Done on today’s tasks, and those taps show in your Today log as “Sitter”. The link stops after ${SITTER_DAYS} days, or when you stop it.`}
          </p>
          <Field label="Note for the sitter (optional)">
            <Textarea
              name="sitter-note"
              maxLength={SITTER_NOTE_MAX}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder={
                name
                  ? 'Luna hides under the bed. Food is in the cupboard.'
                  : 'Food is in the cupboard.'
              }
            />
          </Field>
          <Field label="Your phone for the sitter (optional)">
            <Input
              name="sitter-phone"
              type="tel"
              autoComplete="tel"
              maxLength={SITTER_PHONE_MAX}
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              placeholder="Your number"
            />
          </Field>
          {error && (
            <p className="auth-error" role="alert">
              {error}
            </p>
          )}
          <div className="sitter-link-actions">
            <Button type="button" onClick={() => void create()} disabled={busy}>
              {busy ? 'Making link…' : 'Create link'}
            </Button>
            {link && (
              <Button
                type="button"
                variant="ghost"
                disabled={busy}
                onClick={() => {
                  setEditing(false)
                  setError('')
                }}
              >
                Cancel
              </Button>
            )}
          </div>
          <Note>
            Weekly tasks stay in sync while the link is active. Make a new link after you change the
            food plan, your note, your phone or a vet.
          </Note>
        </>
      )}
    </Card>
  )
}
