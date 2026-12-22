import { useState, type ChangeEvent, type ReactNode } from 'react'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Field, Input, Select } from '../../components/ui/Field'
import { ImageViewer } from '../../components/ui/ImageViewer'
import { Note, Tag } from '../../components/ui/Tag'
import { useToast } from '../../components/ui/Toast'
import {
  CLAIM_RULES,
  CLAIM_VISIT_TYPES,
  CLAIM_WINDOW,
  HISTORY_LIMIT,
  activeRules,
  amountOf,
  claimDaysLeft,
  claimDueDate,
  claimReadiness,
  missingRules,
  ruleReady,
  type ClaimRule,
} from '../../lib/claimRules'
import { claimPacketPdf, type ClaimPacket } from '../../lib/claimPdf'
import { readFile, readImage } from '../../lib/file'
import { age, fmt, rand, timeAgo } from '../../lib/format'
import { saveBlob } from '../../lib/idCard'
import { useFileSrc } from '../../lib/useFileSrc'
import { usePet } from '../../store/PetStore'
import type { Claim, ClaimItemId, ClaimVisitType, FileData } from '../../types'

type ClaimEditorProps = { claim: Claim; onBack: () => void }

const fileName = (claim: Claim) =>
  'petlyfe-claim-' + claim.visitType.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-' + claim.treatmentDate

/** The badge on a checklist item: missing, uploaded, or checked by the owner. */
function ItemBadge({ claim, rule }: { claim: Claim; rule: ClaimRule }) {
  if (!ruleReady(claim, rule)) {
    // A recommended item is not missing: the claim can go without it.
    return rule.required(claim) ? (
      <span className="tag warn">Missing</span>
    ) : (
      <span className="tag">Not added</span>
    )
  }
  if (claim.checked.includes(rule.id)) return <span className="tag ok">Verified</span>
  return <span className="tag">Uploaded</span>
}

/** One saved claim file: a photo opens on screen, a PDF in a new tab. */
function ClaimFileView({ file }: { file: FileData }) {
  const src = useFileSrc(file)
  const [open, setOpen] = useState(false)

  if (!file) return null
  if (!src) return <span className="note">Opening…</span>

  if (file.type.startsWith('image/')) {
    return (
      <>
        <Button variant="ghost" type="button" onClick={() => setOpen(true)}>
          View file
        </Button>
        <ImageViewer src={open ? src : null} alt={file.name} onClose={() => setOpen(false)} />
      </>
    )
  }

  return (
    <a className="btn ghost" href={src} target="_blank" rel="noreferrer" download={file.name}>
      Open file
    </a>
  )
}

/** A card whose body opens and closes, so a long checklist stays short on a phone. */
function Section({
  title,
  summary,
  open,
  onToggle,
  children,
}: {
  title: string
  summary: string
  open: boolean
  onToggle: () => void
  children: ReactNode
}) {
  return (
    <Card>
      <button type="button" className="sec-head" aria-expanded={open} onClick={onToggle}>
        <span>
          <b>{title}</b>
          <Note>{summary}</Note>
        </span>
        <span className="sec-arrow" aria-hidden="true">
          {open ? '▴' : '▾'}
        </span>
      </button>
      {open && <div style={{ marginTop: 6 }}>{children}</div>}
    </Card>
  )
}

export function ClaimEditor({ claim, onBack }: ClaimEditorProps) {
  const { state, update, switchPet, sync } = usePet()
  const { notify } = useToast()
  const [draft, setDraft] = useState<Claim>(claim)
  const [openContext, setOpenContext] = useState(true)
  const [openDocs, setOpenDocs] = useState(true)
  const [showMissing, setShowMissing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [packet, setPacket] = useState<ClaimPacket | null>(null)

  const pet = state.pet
  const readiness = claimReadiness(draft)
  const missing = missingRules(draft)
  const left = claimDaysLeft(draft)
  const due = claimDueDate(draft)
  const pct = readiness.total ? Math.round((readiness.ready / readiness.total) * 100) : 100

  /** One short line: did the newest save reach the cloud, or stay on this phone? */
  const cloudLine = !sync
    ? 'Only on this phone. PetLyfe Care saves it in the cloud.'
    : sync.state === 'saving'
      ? 'Saving to the cloud…'
      : sync.state === 'failed'
        ? 'Not in the cloud yet. It is still on this phone.'
        : sync.at
          ? 'Saved in the cloud ' + timeAgo(sync.at) + '.'
          : 'Saved in the cloud.'
  const cloudMiss = !sync || sync.state === 'failed'

  // The linked vet visit, when the owner picked one from this pet's visits.
  const linked = draft.visitId
    ? state.visits.find((visit) => visit.id === draft.visitId)
    : undefined
  const visitOptions = [...state.visits].sort((a, b) =>
    (b.date || '').localeCompare(a.date || ''),
  )

  /** Link a visit and fill the claim from it. A typed amount is never replaced. */
  const linkVisit = (value: string) => {
    if (!value) {
      commit({ ...draft, visitId: undefined })
      notify('Vet visit unlinked')
      return
    }
    const visit = state.visits.find((item) => String(item.id) === value)
    if (!visit) return
    const fillAmount = !draft.amount.trim() && Boolean(visit.amt && visit.amt > 0)
    const next: Claim = {
      ...draft,
      visitId: visit.id,
      treatmentDate: visit.date || draft.treatmentDate,
      practice: draft.practice.trim() ? draft.practice : visit.doctor,
    }
    if (fillAmount) next.amount = (visit.amt ?? 0).toFixed(2)
    commit(next)
    notify(fillAmount ? 'Visit linked and claim amount filled' : 'Vet visit linked')
  }

  /** Copy the linked visit's amount paid into the claim amount. */
  const useVisitAmount = () => {
    if (!linked?.amt || linked.amt <= 0) return
    commit({ ...draft, amount: linked.amt.toFixed(2) })
    notify('Claim amount set from the visit')
  }

  const set = (change: Partial<Claim>) => setDraft((current) => ({ ...current, ...change }))

  /** Write the draft onto the saved claim, so progress survives a reload. */
  const commit = (next: Claim) => {
    setDraft(next)
    update((data) => {
      const saved = data.claims.find((item) => item.id === next.id)
      if (!saved) return
      Object.assign(saved, next, { updated: new Date().toISOString() })
      // The insurer and policy stay on the pet, so the next claim starts filled in.
      if (next.insurer.trim()) data.pet.insurer = next.insurer.trim()
      if (next.policy.trim()) data.pet.policy = next.policy.trim()
    })
  }

  const setFile = (id: ClaimItemId, file: FileData) => {
    const items = { ...draft.itemFiles }
    if (file) items[id] = file
    else delete items[id]
    const checked = file ? draft.checked : draft.checked.filter((key) => key !== id)
    commit({ ...draft, itemFiles: items, checked })
  }

  const pick = async (id: ClaimItemId, event: ChangeEvent<HTMLInputElement>) => {
    const raw = event.target.files?.[0] ?? null
    event.target.value = ''
    if (!raw) return
    let file: FileData = null
    if (raw.type.startsWith('image/')) file = await readImage(raw, 1400)
    else if (raw.type === 'application/pdf') file = await readFile(raw)
    else {
      notify('Choose a photo or a PDF')
      return
    }
    if (!file) return
    setFile(id, file)
    notify('Document saved')
  }

  const toggleChecked = (id: ClaimItemId) => {
    const checked = draft.checked.includes(id)
      ? draft.checked.filter((key) => key !== id)
      : [...draft.checked, id]
    commit({ ...draft, checked })
  }

  const startExport = async () => {
    commit(draft)
    if (missing.length) {
      setShowMissing(true)
      return
    }
    setBusy(true)
    try {
      const built = await claimPacketPdf(draft, pet, state.acct)
      setPacket(built)
      commit({ ...draft, status: 'ready' })
      notify('Packet ready')
    } catch {
      notify('Could not build the packet. Try again.')
    }
    setBusy(false)
  }

  const download = () => {
    if (!packet) return
    saveBlob(packet.blob, fileName(draft) + '.pdf')
  }

  const share = async () => {
    if (!packet) return
    const file = new File([packet.blob], fileName(draft) + '.pdf', { type: 'application/pdf' })
    const canShare = typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })
    if (canShare) {
      try {
        await navigator.share({
          files: [file],
          title: 'Insurance claim: ' + (pet.name.trim() || 'Pet'),
          text: 'Claim packet for ' + (draft.insurer || 'the insurer'),
        })
        return
      } catch {
        /* the person closed the share sheet */
        return
      }
    }
    download()
    notify('Sharing is not on this browser, so the packet was saved to this device')
  }

  const email = () => {
    const subject = 'Insurance claim: ' + (pet.name.trim() || 'Pet')
    const body = [
      'Insurer: ' + (draft.insurer || '—'),
      'Policy number: ' + (draft.policy || '—'),
      'Pet: ' + (pet.name.trim() || 'Pet') + (pet.microchip ? ' · microchip ' + pet.microchip : ''),
      'Treatment date: ' + fmt(draft.treatmentDate),
      'Visit type: ' + draft.visitType,
      'Claim amount: R' + amountOf(draft).toFixed(2),
      '',
      'The claim packet PDF is attached to this email.',
    ].join('\n')
    window.location.href =
      'mailto:?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body)
  }

  const ruleRow = (rule: ClaimRule) => {
    const file = draft.itemFiles[rule.id]
    const required = rule.required(draft)
    return (
      <div key={rule.id} className="claim-item">
        <div className="row">
          <b>{rule.label}</b>
          <ItemBadge claim={draft} rule={rule} />
        </div>
        <Note>
          {rule.helper}
          {required ? '' : ' Recommended, not required.'}
        </Note>

        {rule.kind === 'input' && rule.id === 'details' && (
          <div className="grid" style={{ marginTop: 6 }}>
            <Field label="Practice name">
              <Input
                value={draft.practice}
                placeholder="Sunridge Vet"
                onChange={(event) => set({ practice: event.target.value })}
                onBlur={() => commit(draft)}
              />
            </Field>
            <Field label="Vet registration no.">
              <Input
                value={draft.vetReg}
                placeholder="SAVC 12345"
                onChange={(event) => set({ vetReg: event.target.value })}
                onBlur={() => commit(draft)}
              />
            </Field>
          </div>
        )}

        {rule.kind === 'input' && rule.id === 'preauth' && (
          <Field label="Reference number">
            <Input
              value={draft.preauth}
              placeholder="PA-2026-00123"
              onChange={(event) => set({ preauth: event.target.value })}
              onBlur={() => commit(draft)}
            />
          </Field>
        )}

        {rule.kind === 'file' && (
          <div className="row" style={{ marginTop: 6 }}>
            <span className="claim-file-name">
              {file ? file.name : 'No file yet'}
            </span>
            <span>
              <label className="file-btn">
                {file ? 'Replace' : 'Add file'}
                <input
                  type="file"
                  accept="image/*,application/pdf"
                  hidden
                  onChange={(event) => void pick(rule.id, event)}
                />
              </label>
            </span>
          </div>
        )}

        {rule.kind === 'file' && file && (
          <div className="row" style={{ marginTop: 6 }}>
            <ClaimFileView file={file} />
            <span className="claim-file-actions">
              <Button variant="ghost" type="button" onClick={() => toggleChecked(rule.id)}>
                {draft.checked.includes(rule.id) ? 'Checked' : 'Looks right'}
              </Button>
              <Button variant="ghost" type="button" onClick={() => setFile(rule.id, null)}>
                Remove
              </Button>
            </span>
          </div>
        )}
      </div>
    )
  }

  return (
    <>
      <div className="row">
        <Button variant="ghost" type="button" onClick={onBack}>
          ‹ All claims
        </Button>
        <Tag>{draft.status === 'ready' ? 'Ready' : 'Draft'}</Tag>
      </div>
      <small className={cloudMiss ? 'note claim-cloud miss' : 'note claim-cloud'}>
        {cloudLine}
      </small>

      <Card>
        <div className="row">
          <div className="claim-intro">
            <b>Claim readiness</b>
            <Note>
              {readiness.ready} of {readiness.total} required items ready
            </Note>
          </div>
          <b className="claim-pct">{pct}%</b>
        </div>
        <div className="prog" role="progressbar" aria-valuenow={readiness.ready} aria-valuemin={0} aria-valuemax={readiness.total}>
          <i style={{ width: pct + '%' }} />
        </div>
        <div className="claim-chips">
          <span className={'tag' + (left !== null && left < 0 ? ' warn' : '')}>
            {left === null
              ? 'Add the treatment date'
              : left < 0
                ? 'Window closed ' + Math.abs(left) + ' days ago'
                : left + (left === 1 ? ' day left to submit' : ' days left to submit')}
          </span>
          {due && <Tag>{'By ' + fmt(due)}</Tag>}
        </div>

        <div className="grid" style={{ marginTop: 8 }}>
          <Field label="Treatment date">
            <Input
              type="date"
              value={draft.treatmentDate}
              onChange={(event) => commit({ ...draft, treatmentDate: event.target.value })}
            />
          </Field>
          <Field label="Submit window (days)">
            <Input
              type="number"
              min={1}
              inputMode="numeric"
              value={draft.window}
              onChange={(event) => set({ window: Number(event.target.value) || CLAIM_WINDOW })}
              onBlur={() => commit(draft)}
            />
          </Field>
        </div>
      </Card>

      {!draft.tipDismissed && (
        <Card>
          <div className="row">
            <b>At the vet</b>
            <Button
              variant="ghost"
              type="button"
              aria-label="Dismiss the tip"
              onClick={() => commit({ ...draft, tipDismissed: true })}
            >
              ×
            </Button>
          </div>
          <Note>
            Ask reception for the itemized invoice and the clinical notes before you pay. It is
            much harder to get them later.
          </Note>
        </Card>
      )}

      <Section
        title="Visit & claim context"
        summary={draft.visitType + ' · ' + (draft.treatmentDate ? fmt(draft.treatmentDate) : 'No date')}
        open={openContext}
        onToggle={() => setOpenContext((value) => !value)}
      >
        <Field label="Pet">
          <Select
            value={state.active}
            options={state.pets.map((slot) => slot.pet.name.trim() || 'Unnamed pet')}
            onChange={(event) => {
              const slot = state.pets[Number(event.target.value)]
              if (slot && slot.id !== state.active) {
                commit(draft)
                switchPet(slot.id)
                notify('The claim list now shows ' + (slot.pet.name.trim() || 'that pet'))
              }
            }}
          />
        </Field>
        <Note>
          {[pet.name.trim() || 'Pet', pet.breed, pet.birthday ? age(pet.birthday) : '', pet.microchip ? 'Chip ' + pet.microchip : '']
            .filter(Boolean)
            .join(' · ')}
        </Note>

        <div className="grid">
          <Field label="Insurer">
            <Input
              value={draft.insurer}
              placeholder="Insurer name"
              onChange={(event) => set({ insurer: event.target.value })}
              onBlur={() => commit(draft)}
            />
          </Field>
          <Field label="Policy number">
            <Input
              value={draft.policy}
              placeholder="Policy no."
              onChange={(event) => set({ policy: event.target.value })}
              onBlur={() => commit(draft)}
            />
          </Field>
        </div>

        <Field label="First date symptoms appeared">
          <Input
            type="date"
            value={draft.symptomDate}
            onChange={(event) => commit({ ...draft, symptomDate: event.target.value })}
          />
        </Field>
        <Note>Used by insurers to check waiting periods and pre-existing conditions.</Note>

        <Field label="Visit type">
          <Select
            value={draft.visitType}
            options={CLAIM_VISIT_TYPES}
            onChange={(event) =>
              commit({ ...draft, visitType: event.target.value as ClaimVisitType })
            }
          />
        </Field>

        <Field label="Linked vet visit (optional)">
          <select
            value={draft.visitId ? String(draft.visitId) : ''}
            onChange={(event) => linkVisit(event.target.value)}
          >
            <option value="">No linked visit</option>
            {draft.visitId && !linked && (
              <option value={String(draft.visitId)}>Linked visit (not found)</option>
            )}
            {visitOptions.map((visit) => (
              <option key={visit.id} value={visit.id}>
                {[
                  visit.date ? fmt(visit.date) : 'No date',
                  visit.doctor || 'Doctor visit',
                  visit.amt && visit.amt > 0 ? rand(visit.amt) : 'No amount',
                ].join(' · ')}
              </option>
            ))}
          </select>
        </Field>
        {linked ? (
          <div className="claim-visit">
            <Note>
              {[
                'From vet visit: ' + (linked.doctor || 'Doctor visit'),
                linked.date ? fmt(linked.date) : null,
                linked.amt && linked.amt > 0 ? rand(linked.amt) : 'No amount paid added yet',
              ]
                .filter(Boolean)
                .join(' · ')}
            </Note>
            {linked.amt && linked.amt > 0 ? (
              <Button type="button" variant="ghost" onClick={useVisitAmount}>
                Use visit amount
              </Button>
            ) : null}
          </div>
        ) : draft.visitId ? (
          <Note>The linked visit was deleted. The claim keeps its own amount and files.</Note>
        ) : null}

        <Field label="Claim amount (Rand)">
          <Input
            inputMode="decimal"
            value={draft.amount}
            placeholder="2450.00"
            onChange={(event) => set({ amount: event.target.value })}
            onBlur={() => commit(draft)}
          />
        </Field>

        {/* The switches are buttons, so they sit beside a label, never inside one. */}
        <div>
          <span className="claim-label">Who paid the vet</span>
          <div className="seg">
            <button
              type="button"
              aria-current={draft.paidBy === 'owner' ? 'page' : undefined}
              className={draft.paidBy === 'owner' ? undefined : 'ghost'}
              onClick={() => commit({ ...draft, paidBy: 'owner' })}
            >
              I paid the vet
            </button>
            <button
              type="button"
              aria-current={draft.paidBy === 'vet' ? 'page' : undefined}
              className={draft.paidBy === 'vet' ? undefined : 'ghost'}
              onClick={() => commit({ ...draft, paidBy: 'vet' })}
            >
              Vet claims directly
            </button>
          </div>
        </div>

        <div>
          <span className="claim-label">The claim includes prescription medicine</span>
          <div className="seg">
            <button
              type="button"
              aria-current={draft.meds ? 'page' : undefined}
              className={draft.meds ? undefined : 'ghost'}
              onClick={() => commit({ ...draft, meds: true })}
            >
              Yes
            </button>
            <button
              type="button"
              aria-current={!draft.meds ? 'page' : undefined}
              className={!draft.meds ? undefined : 'ghost'}
              onClick={() => commit({ ...draft, meds: false })}
            >
              No
            </button>
          </div>
        </div>
      </Section>

      <Section
        title="Document checklist"
        summary={readiness.ready + ' of ' + readiness.total + ' ready · ' + activeRules(draft).length + ' items'}
        open={openDocs}
        onToggle={() => setOpenDocs((value) => !value)}
      >
        {activeRules(draft).map(ruleRow)}
        {activeRules(draft).length < CLAIM_RULES.length && (
          <Note>
            Only the items this claim needs are shown. A surgery, a scan, medicine or an amount over
            R{HISTORY_LIMIT.toLocaleString('en-ZA')} adds more.
          </Note>
        )}
      </Section>

      <Card>
        <div className="row">
          <Button type="button" variant="ghost" onClick={() => commit({ ...draft, status: 'draft' })}>
            Save draft
          </Button>
          <Button type="button" disabled={busy} onClick={() => void startExport()}>
            {busy ? 'Building…' : 'Export packet'}
          </Button>
        </div>
        <Note>
          The packet is a PDF with this summary and every photo you saved. Call it ready when all
          required items are in.
        </Note>
      </Card>

      {packet && (
        <Card>
          <b>Claim summary</b>
          <div className="facts" style={{ marginTop: 6 }}>
            <div className="fact">
              <span className="k">Pet</span>
              <span className="fact-v">{pet.name.trim() || 'Pet'}</span>
            </div>
            <div className="fact">
              <span className="k">Insurer</span>
              <span className="fact-v">{draft.insurer || 'Not set'}</span>
            </div>
            <div className="fact">
              <span className="k">Policy</span>
              <span className="fact-v">{draft.policy || 'Not set'}</span>
            </div>
            <div className="fact">
              <span className="k">Amount</span>
              <span className="fact-v">R{amountOf(draft).toFixed(2)}</span>
            </div>
            <div className="fact">
              <span className="k">Documents in the PDF</span>
              <span className="fact-v">{packet.included.length + 1}</span>
            </div>
          </div>
          {packet.separate.length > 0 && (
            <Note>Send these too, beside the PDF: {packet.separate.join(', ')}.</Note>
          )}
          <div className="row" style={{ marginTop: 8 }}>
            <Button type="button" variant="ghost" onClick={download}>
              Download PDF
            </Button>
            <Button type="button" onClick={() => void share()}>
              Share
            </Button>
          </div>
          <div style={{ marginTop: 8 }}>
            <Button type="button" variant="ghost" onClick={email}>
              Email the insurer
            </Button>
          </div>
        </Card>
      )}

      {showMissing && (
        <div className="sheet" role="dialog" aria-modal="true" aria-label="Items still missing">
          <div className="sheet-card">
            <b>Not ready yet</b>
            <Note>
              {missing.length === 1
                ? 'One required item is still missing.'
                : missing.length + ' required items are still missing.'}
            </Note>
            <ul className="sheet-list">
              {missing.map((rule) => (
                <li key={rule.id}>{rule.label}</li>
              ))}
            </ul>
            <div className="row" style={{ marginTop: 8 }}>
              <Button type="button" variant="ghost" onClick={() => setShowMissing(false)}>
                Close
              </Button>
              <Button
                type="button"
                onClick={() => {
                  setShowMissing(false)
                  setOpenDocs(true)
                }}
              >
                Fix now
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
