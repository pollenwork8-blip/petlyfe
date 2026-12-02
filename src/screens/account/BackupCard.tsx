import { useRef, useState, type ChangeEvent } from 'react'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Note } from '../../components/ui/Tag'
import { useToast } from '../../components/ui/Toast'
import { backupText, parseBackup, type RestoredBackup } from '../../lib/backup'
import { downloadText, fileSlug } from '../../lib/download'
import { fmt } from '../../lib/format'
import { petName } from '../../lib/pet'
import { usePet } from '../../store/PetStore'

/** One file out, one file back in. Both stay on this device. */
export function BackupCard() {
  const { state, update } = usePet()
  const { notify } = useToast()
  const picker = useRef<HTMLInputElement>(null)
  const [pending, setPending] = useState<(RestoredBackup & { name: string }) | null>(null)
  const [confirming, setConfirming] = useState(false)

  const download = () => {
    downloadText(
      fileSlug(petName(state.pet)) + '-petlyfe-backup.json',
      backupText(state),
      'application/json',
    )
    notify('Backup downloaded')
  }

  const choose = async (event: ChangeEvent<HTMLInputElement>) => {
    const chosen = event.target.files?.[0]
    event.target.value = ''
    if (!chosen) return
    const restored = parseBackup(await chosen.text())
    if (!restored) {
      notify('That file isn’t a PetLyfe backup')
      return
    }
    setConfirming(false)
    setPending({ ...restored, name: chosen.name })
  }

  const restore = () => {
    if (!pending) {
      return
    }
    const next = pending.data
    update((draft) => {
      // A handle is claimed once, and tracker activation belongs to this device,
      // so neither travels in the file.
      const username = draft.acct.username
      const tracker = draft.tracker
      Object.assign(draft, next)
      draft.acct = { ...next.acct, username }
      draft.tracker = tracker
    })
    notify('Backup restored')
    setPending(null)
    setConfirming(false)
  }

  return (
    <Card>
      <div className="k">Backup &amp; restore</div>
      <Note>
        One file with your pet’s profile, records, care log, budget and orders. Photos are
        included, so keep it somewhere private.
      </Note>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
        <Button type="button" onClick={download}>
          Download backup
        </Button>
        <Button type="button" variant="ghost" onClick={() => picker.current?.click()}>
          Restore from file
        </Button>
      </div>
      <input
        ref={picker}
        type="file"
        accept="application/json,.json"
        hidden
        onChange={choose}
      />

      {pending && (
        <div style={{ marginTop: 10 }}>
          <div className="k">Chosen file</div>
          <div className="v" style={{ fontSize: 14 }}>
            {petName(pending.data.pet)} · {pending.data.rec.length} records ·{' '}
            {pending.data.log.length} log entries
          </div>
          <Note>
            {pending.name}
            {pending.exported && !Number.isNaN(new Date(pending.exported).getTime())
              ? ' · exported ' + fmt(pending.exported.slice(0, 10))
              : ''}
          </Note>
          <Note>Replaces everything for this account on this device.</Note>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
            <Button type="button" variant="ghost" onClick={() => setPending(null)}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="ghost"
              style={{ color: 'var(--danger)' }}
              onClick={() => {
                if (!confirming) {
                  setConfirming(true)
                  return
                }
                restore()
              }}
            >
              {confirming ? 'Tap again to replace' : 'Replace my data'}
            </Button>
          </div>
        </div>
      )}
    </Card>
  )
}
