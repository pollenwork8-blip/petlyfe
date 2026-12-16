import { useRef, useState } from 'react'
import { Button } from './Button'
import { Note } from './Tag'
import { useToast } from './Toast'
import { usePet, type CopySummary } from '../../store/PetStore'

const when = (iso: string): string =>
  new Date(iso).toLocaleString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })

function line(copy: CopySummary): string {
  const pet = copy.pets > 1 ? copy.pet + ' + ' + (copy.pets - 1) + ' more' : copy.pet
  const facts = [
    copy.pets + (copy.pets === 1 ? ' pet' : ' pets'),
    copy.records + (copy.records === 1 ? ' record' : ' records'),
    copy.files + (copy.files === 1 ? ' file' : ' files'),
  ].join(' · ')
  return copy.pet === 'No pet name' ? facts : pet + ' · ' + facts
}

/**
 * Shown when the phone and the cloud hold different copies of the account.
 * Care stays paused until the user picks which copy to keep.
 */
export function SyncConflict() {
  const { conflict, resolveConflict } = usePet()
  const { notify } = useToast()
  const [busy, setBusy] = useState<'cloud' | 'phone' | null>(null)
  const busyRef = useRef(false)

  if (!conflict) return null

  const choose = async (choice: 'cloud' | 'phone') => {
    if (busyRef.current) return
    busyRef.current = true
    setBusy(choice)
    const result = await resolveConflict(choice)
    busyRef.current = false
    setBusy(null)
    if (result === 'failed') {
      notify('Could not save this phone’s copy to the cloud. Check your connection and try again.')
    } else if (result === 'changed') {
      notify('The cloud copy changed. Check the two copies again.')
    } else if (choice === 'cloud') {
      notify('Cloud copy restored on this phone')
    } else {
      notify('This phone’s copy is now in the cloud')
    }
  }

  return (
    <div
      className="sheet copy-sheet"
      role="dialog"
      aria-modal="true"
      aria-labelledby="copy-choice-title"
    >
      <div className="sheet-card">
        <b id="copy-choice-title">Choose which copy to keep</b>
        <Note>
          Your PetLyfe Care account already has a cloud copy, and this phone has its own copy. Care
          is paused until you choose.
        </Note>

        <div className="copy-option">
          <div className="k">Cloud copy</div>
          <span className="copy-what">{line(conflict.cloud)}</span>
          <Note>Saved {when(conflict.cloud.savedAt)}</Note>
          <Button type="button" disabled={busy !== null} onClick={() => void choose('cloud')}>
            {busy === 'cloud' ? 'Restoring…' : 'Use the cloud copy'}
          </Button>
          <Note>This replaces what is on this phone.</Note>
        </div>

        <div className="copy-option">
          <div className="k">This phone</div>
          <span className="copy-what">{line(conflict.local)}</span>
          <Note>Saved {when(conflict.local.savedAt)}</Note>
          <Button
            type="button"
            variant="ghost"
            disabled={busy !== null}
            onClick={() => void choose('phone')}
          >
            {busy === 'phone' ? 'Saving to the cloud…' : 'Keep this phone’s copy'}
          </Button>
          <Note>This replaces the cloud copy.</Note>
        </div>
      </div>
    </div>
  )
}
