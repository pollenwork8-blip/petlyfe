import { useState, type ChangeEvent, type ReactNode } from 'react'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Field, Input, Select } from '../../components/ui/Field'
import { ImageViewer } from '../../components/ui/ImageViewer'
import { Note } from '../../components/ui/Tag'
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
import { Icon, type IconName } from '../../lib/icons'
import { saveBlob } from '../../lib/idCard'
import { useFileSrc } from '../../lib/useFileSrc'
import { usePet } from '../../store/PetStore'
import type { Claim, ClaimItemId, ClaimVisitType, FileData } from '../../types'

type ClaimEditorProps = { claim: Claim; onBack: () => void }

const fileName = (claim: Claim) =>
  'petlyfe-claim-' + claim.visitType.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-' + claim.treatmentDate

/** Icon and tone for one checklist item, by what it is. */
function ruleLook(rule: ClaimRule): { icon: IconName; tone: string } {
  switch (rule.id) {
    case 'invoice':
      return { icon: 'clip', tone: 'tone-feed' }
    case 'payment':
      return { icon: 'wallet', tone: 'tone-walk' }
    case 'notes':
      return { icon: 'file', tone: 'tone-meds' }
    case 'details':
      return { icon: 'user', tone: 'tone-other' }
    case 'preauth':
      return { icon: 'shield', tone: 'tone-feed' }
    case 'approval':
      return { icon: 'check', tone: 'tone-walk' }
    case 'history':
      return { icon: 'clock', tone: 'tone-other' }
    case 'prescription':
      return { icon: 'syringe', tone: 'tone-meds' }
  }
  return { icon: 'file', tone: 'tone-other' }
}

/** The badge on a checklist item: still needed, added, or checked by the owner. */
function ItemBadge({ claim, rule }: { claim: Claim; rule: ClaimRule }) {
  if (!ruleReady(claim, rule)) {
    // A recommended item is not missing: the claim can go without it.
    return rule.required(claim) ? (
      <span className="tag warn">Still needed</span>
    ) : (
      <span className="tag">Optional</span>
    )
  }
  return (
    <span className="tag ok">
      <Icon name="check" size={11} />
      {claim.checked.includes(rule.id) ? 'Checked' : 'Added'}
    </span>
  )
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
  icon,
  tone,
  open,
  onToggle,
  id,
  children,
}: {
  title: string
  summary: string
  icon: IconName
  tone: string
  open: boolean
  onToggle: () => void
  id?: string
  children: ReactNode
}) {
  return (
    <Card id={id}>
      <button
        type="button"
        className="sec-head claim-sec-head"
        aria-expanded={open}
        onClick={onToggle}
      >
        <span className="claim-sec-title">
          <span className={'claim-sec-ic ' + tone} aria-hidden="true">
            <Icon name={icon} size={15} />
          </span>
          <span className="claim-sec-copy">
            <b>{title}</b>
            <Note>{summary}</Note>
          </span>
        </span>
        <span className="sec-arrow" aria-hidden="true">
          {open ? '▴' : '▾'}
        </span>
      </button>
      {open && <div className="claim-sec-body">{children}</div>}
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
  const nextRule = missing[0] ?? null
  const left = claimDaysLeft(draft)
  const due = claimDueDate(draft)
  const pct = readiness.total ? Math.round((readiness.ready / readiness.total) * 100) : 100

  /** Open the list of needed items and bring it into view. */
  const goToDocs = () => {
    setOpenDocs(true)
    window.setTimeout(() => {
      document.getElementById('claim-docs')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }, 60)
  }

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
    const look = ruleLook(rule)
    const ready = ruleReady(draft, rule)
    return (
      <div key={rule.id} className={'claim-item' + (ready ? ' is-ready' : ' is-needed')}>
        <div className="claim-item-head">
          <span className={'claim-item-ic ' + look.tone} aria-hidden="true">
            <Icon name={look.icon} size={14} />
          </span>
          <b>{rule.label}</b>
          <ItemBadge claim={draft} rule={rule} />
        </div>
        <Note>
          {rule.helper}
          {required ? '' : ' Recommended, not required.'}
        </Note>

        {rule.kind === 'input' && rule.id === 'details' && (
          <div className="grid" style={{ marginTop: 7 }}>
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

        {rule.kind === 'file' && !file && (
          <label className="claim-drop">
            <Icon name="camera" size={14} />
            Add photo or PDF
            <input
              type="file"
              accept="image/*,application/pdf"
              hidden
              onChange={(event) => void pick(rule.id, event)}
            />
          </label>
        )}

        {rule.kind === 'file' && file && (
          <>
            <div className="claim-file-row">
              <span className="claim-file-ic" aria-hidden="true">
                <Icon name={file.type.startsWith('image/') ? 'camera' : 'file'} size={13} />
              </span>
              <span className="claim-file-name">{file.name}</span>
              <label className="claim-file-replace">
                Replace
                <input
                  type="file"
                  accept="image/*,application/pdf"
                  hidden
                  onChange={(event) => void pick(rule.id, event)}
                />
              </label>
            </div>
            <div className="claim-file-actions">
              <ClaimFileView file={file} />
              <Button variant="ghost" type="button" onClick={() => toggleChecked(rule.id)}>
                {draft.checked.includes(rule.id) ? 'Checked' : 'Looks right'}
              </Button>
              <Button variant="ghost" type="button" onClick={() => setFile(rule.id, null)}>
                Remove
              </Button>
            </div>
          </>
        )}
      </div>
    )
  }

  return (
    <>
      <div className="claim-top">
        <Button variant="ghost" type="button" className="claim-back" onClick={onBack}>
          <Icon name="arrowLeft" size={14} />
          All claims
        </Button>
        <span className={'claim-status ' + (draft.status === 'ready' ? 'is-ready' : 'is-draft')}>
          {draft.status === 'ready' ? 'Ready' : 'Draft'}
        </span>
      </div>
      <small className={cloudMiss ? 'note claim-cloud miss' : 'note claim-cloud'}>
        {cloudLine}
      </small>

      <Card className="claim-progress">
        <div className="claim-progress-head">
          <span className="claim-progress-ic" aria-hidden="true">
            <Icon name="shield" size={16} />
          </span>
          <div className="claim-intro">
            <b>Claim progress</b>
            <Note>
              {readiness.ready} of {readiness.total} items ready
            </Note>
          </div>
          <b className="claim-pct">{pct}%</b>
        </div>
        <div
          className="prog claim-prog"
          role="progressbar"
          aria-label="Claim items ready"
          aria-valuenow={readiness.ready}
          aria-valuemin={0}
          aria-valuemax={readiness.total}
        >
          <i style={{ width: pct + '%' }} />
        </div>
        <div className="claim-chips">
          <span className={'claim-chip ' + (left !== null && left < 0 ? 'late' : 'time')}>
            <Icon name="clock" size={11} />
            {left === null
              ? 'Add the treatment date'
              : left < 0
                ? 'Window closed ' + Math.abs(left) + ' days ago'
                : left + (left === 1 ? ' day left to submit' : ' days left to submit')}
          </span>
          {due && (
            <span className="claim-chip plain">
              <Icon name="calendar" size={11} />
              Send by {fmt(due)}
            </span>
          )}
        </div>
        {nextRule ? (
          <div className="claim-next">
            <span className="claim-next-ic" aria-hidden="true">
              <Icon name="arrowRight" size={13} />
            </span>
            <span className="claim-next-copy">
              <b>Next:</b> {nextRule.label}
            </span>
            <Button type="button" variant="ghost" className="claim-next-go" onClick={goToDocs}>
              Show
            </Button>
          </div>
        ) : (
          <div className="claim-next is-done">
            <span className="claim-next-ic" aria-hidden="true">
              <Icon name="check" size={13} />
            </span>
            <span className="claim-next-copy">
              <b>All items ready.</b> Make the PDF at the bottom.
            </span>
          </div>
        )}
      </Card>

      {!draft.tipDismissed && (
        <Card className="claim-tip">
          <div className="claim-tip-head">
            <span className="claim-tip-ic" aria-hidden="true">
              <Icon name="sparkle" size={15} />
            </span>
            <b>At the vet</b>
            <Button
              variant="ghost"
              type="button"
              className="claim-tip-x"
              aria-label="Dismiss the tip"
              onClick={() => commit({ ...draft, tipDismissed: true })}
            >
              ×
            </Button>
          </div>
          <Note>
            Ask for the itemized invoice and clinical notes before you pay. They are harder to get
            later.
          </Note>
        </Card>
      )}

      <Section
        id="claim-visit"
        icon="clip"
        tone="tone-feed"
        title="Visit details"
        summary={
          draft.visitType + ' · ' + (draft.treatmentDate ? fmt(draft.treatmentDate) : 'No date')
        }
        open={openContext}
        onToggle={() => setOpenContext((value) => !value)}
      >
        {state.pets.length > 1 && (
          <Field label="For pet">
            <select
              value={state.active}
              onChange={(event) => {
                const slot = state.pets.find((item) => item.id === event.target.value)
                if (slot && slot.id !== state.active) {
                  commit(draft)
                  switchPet(slot.id)
                  notify('The claim list now shows ' + (slot.pet.name.trim() || 'that pet'))
                }
              }}
            >
              {state.pets.map((slot) => (
                <option key={slot.id} value={slot.id}>
                  {slot.pet.name.trim() || 'Unnamed pet'}
                </option>
              ))}
            </select>
          </Field>
        )}
        <div className="claim-pet-line">
          <Icon name="paw" size={12} />
          <span>
            {[
              pet.name.trim() || 'Pet',
              pet.breed,
              pet.birthday ? age(pet.birthday) : '',
              pet.microchip ? 'Chip ' + pet.microchip : '',
            ]
              .filter(Boolean)
              .join(' · ')}
          </span>
        </div>

        <div className="grid">
          <Field label="Treatment date">
            <Input
              type="date"
              value={draft.treatmentDate}
              onChange={(event) => commit({ ...draft, treatmentDate: event.target.value })}
            />
          </Field>
          <Field label="Days to send the claim">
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
        <Note>Your insurer sets this limit. The default is 90 days.</Note>

        <Field label="Visit type">
          <Select
            value={draft.visitType}
            options={CLAIM_VISIT_TYPES}
            onChange={(event) =>
              commit({ ...draft, visitType: event.target.value as ClaimVisitType })
            }
          />
        </Field>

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

        {(visitOptions.length > 0 || draft.visitId) && (
          <>
            <Field label="Use a saved vet visit">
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
          </>
        )}

        <Field label="First date symptoms appeared">
          <Input
            type="date"
            value={draft.symptomDate}
            onChange={(event) => commit({ ...draft, symptomDate: event.target.value })}
          />
        </Field>
        <Note>Insurers use this to check waiting periods and pre-existing conditions.</Note>
      </Section>

      <Section
        id="claim-docs"
        icon="file"
        tone="tone-walk"
        title="What your insurer needs"
        summary={
          readiness.ready +
          ' of ' +
          readiness.total +
          ' ready · ' +
          activeRules(draft).length +
          ' items'
        }
        open={openDocs}
        onToggle={() => setOpenDocs((value) => !value)}
      >
        {activeRules(draft).map(ruleRow)}
        {activeRules(draft).length < CLAIM_RULES.length && (
          <Note>
            Only what this claim needs is shown. Surgery, a scan, medicine or an amount over R
            {HISTORY_LIMIT.toLocaleString('en-ZA')} adds more.
          </Note>
        )}
      </Section>

      <Card className="claim-finish">
        <div className="claim-finish-head">
          <span className="claim-finish-ic" aria-hidden="true">
            <Icon name="file" size={16} />
          </span>
          <div className="claim-intro">
            <b>Make the claim PDF</b>
            <Note>One PDF with your claim and papers. You send it to your insurer.</Note>
          </div>
        </div>
        <div className="claim-finish-actions">
          <Button
            type="button"
            variant="ghost"
            onClick={() => commit({ ...draft, status: 'draft' })}
          >
            Save as draft
          </Button>
          <Button type="button" disabled={busy} onClick={() => void startExport()}>
            {busy ? 'Building…' : 'Make PDF'}
          </Button>
        </div>
      </Card>

      {packet && (
        <Card className="claim-ready">
          <div className="claim-ready-head">
            <span className="claim-ready-ic" aria-hidden="true">
              <Icon name="check" size={16} />
            </span>
            <div className="claim-intro">
              <b>Your claim PDF is ready</b>
              <Note>
                Send it to {draft.insurer.trim() || 'your insurer'} yourself. PetLyfe does not send
                it.
              </Note>
            </div>
          </div>
          <div className="facts claim-facts">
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
          <div className="claim-ready-actions">
            <Button type="button" variant="ghost" onClick={download}>
              Download PDF
            </Button>
            <Button type="button" onClick={() => void share()}>
              Share PDF
            </Button>
          </div>
          <div className="claim-ready-mail">
            <Button type="button" variant="ghost" onClick={email}>
              Email the insurer
            </Button>
          </div>
        </Card>
      )}

      {showMissing && (
        <div className="sheet" role="dialog" aria-modal="true" aria-label="Items still needed">
          <div className="sheet-card claim-missing-card">
            <div className="claim-missing-head">
              <span className="claim-missing-ic" aria-hidden="true">
                <Icon name="clip" size={16} />
              </span>
              <div className="claim-intro">
                <b>A few items still to add</b>
                <Note>
                  {missing.length === 1
                    ? 'Add one more item, then make the PDF.'
                    : 'Add ' + missing.length + ' more items, then make the PDF.'}
                </Note>
              </div>
            </div>
            <ul className="claim-missing-list">
              {missing.map((rule) => {
                const look = ruleLook(rule)
                return (
                  <li key={rule.id}>
                    <span className={'claim-item-ic ' + look.tone} aria-hidden="true">
                      <Icon name={look.icon} size={13} />
                    </span>
                    {rule.label}
                  </li>
                )
              })}
            </ul>
            <div className="row" style={{ marginTop: 10 }}>
              <Button type="button" variant="ghost" onClick={() => setShowMissing(false)}>
                Close
              </Button>
              <Button
                type="button"
                onClick={() => {
                  setShowMissing(false)
                  goToDocs()
                }}
              >
                Show me where
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
