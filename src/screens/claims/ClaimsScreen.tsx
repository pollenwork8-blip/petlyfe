import { useState } from 'react'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { SectionTitle } from '../../components/ui/SectionTitle'
import { Note } from '../../components/ui/Tag'
import { TipGuide } from '../../components/ui/TipGuide'
import { useToast } from '../../components/ui/Toast'
import { amountOf, claimDaysLeft, claimReadiness, missingRules, newClaim } from '../../lib/claimRules'
import { fmt, rand } from '../../lib/format'
import { Icon, type IconName } from '../../lib/icons'
import { hasPetProfile } from '../../lib/pet'
import { TIP_GUIDE } from '../../lib/tips'
import { usePet } from '../../store/PetStore'
import type { Claim } from '../../types'
import { ClaimEditor } from './ClaimEditor'

/** The three short steps a new claim follows, shown while the list is empty. */
const CLAIM_STEPS: { icon: IconName; tone: string; title: string; note: string }[] = [
  { icon: 'calendar', tone: 'tone-feed', title: 'Add the visit', note: 'Date, vet and amount.' },
  { icon: 'file', tone: 'tone-walk', title: 'Add the papers', note: 'Invoice, receipt and vet notes.' },
  { icon: 'share', tone: 'tone-meds', title: 'Make the PDF', note: 'Send it to your insurer.' },
]

/** Claims for the pet on screen: drafts to finish, and packets ready to send. */
export function ClaimsScreen({
  guide = false,
  onGuideClose,
}: {
  /** Show the tip guide above the claims list. */
  guide?: boolean
  /** Close the tip guide. */
  onGuideClose?: () => void
}) {
  const { state, update } = usePet()
  const { notify } = useToast()
  const [editing, setEditing] = useState<number | null>(null)
  const claims = [...state.claims].sort((a, b) => b.updated.localeCompare(a.updated))
  const current = claims.find((claim) => claim.id === editing)
  const pet = state.pet
  const named = hasPetProfile(pet)

  const start = () => {
    const id = Date.now()
    const created = newClaim(id, pet, claims[0])
    update((draft) => {
      draft.claims.unshift(created)
    })
    setEditing(id)
    if (guide) onGuideClose?.()
  }

  const remove = (claim: Claim) => {
    const index = state.claims.findIndex((item) => item.id === claim.id)
    update((draft) => {
      draft.claims = draft.claims.filter((item) => item.id !== claim.id)
    })
    notify('Claim deleted', {
      label: 'Undo',
      run: () =>
        update((draft) => {
          draft.claims.splice(index < 0 ? draft.claims.length : index, 0, claim)
        }),
    })
  }

  if (current) {
    return <ClaimEditor key={current.id} claim={current} onBack={() => setEditing(null)} />
  }

  return (
    <>
      <SectionTitle>Insurance claims</SectionTitle>

      {guide && claims.length === 0 && (
        <TipGuide
          icon="clip"
          title={TIP_GUIDE.claims.title}
          note={TIP_GUIDE.claims.note}
          onClose={() => onGuideClose?.()}
        />
      )}

      <Card className={'claim-new' + (guide && claims.length === 0 ? ' tip-target' : '')}>
        <div className="claim-new-top">
          <span className="claim-new-ic" aria-hidden="true">
            <Icon name="shield" size={16} />
          </span>
          <div className="claim-intro">
            <b>New insurance claim</b>
            <Note>
              {named
                ? pet.name.trim() + ' · keep the visit and papers in one place.'
                : 'Add your pet first.'}
            </Note>
          </div>
        </div>
        <Button type="button" className="claim-new-btn" onClick={start}>
          Start a claim
        </Button>
      </Card>

      {claims.length === 0 && (
        <Card className="claim-how">
          <div className="claim-how-title">How it works</div>
          <div className="claim-steps">
            {CLAIM_STEPS.map((step, index) => (
              <div className="claim-step" key={step.title}>
                <span className={'claim-step-ic ' + step.tone} aria-hidden="true">
                  <Icon name={step.icon} size={15} />
                </span>
                <span className="claim-step-copy">
                  <b>
                    {index + 1}. {step.title}
                  </b>
                  <span>{step.note}</span>
                </span>
              </div>
            ))}
          </div>
        </Card>
      )}

      {claims.map((claim) => {
        const readiness = claimReadiness(claim)
        const left = claimDaysLeft(claim)
        const missing = missingRules(claim).length
        const pct = readiness.total ? Math.round((readiness.ready / readiness.total) * 100) : 100
        const ready = claim.status === 'ready'
        const amount = amountOf(claim)
        const facts = [
          claim.treatmentDate ? fmt(claim.treatmentDate) : 'No treatment date',
          claim.insurer || 'No insurer yet',
          amount > 0 ? rand(amount) : 'No amount',
        ].join(' · ')
        return (
          <Card key={claim.id} className={'claim-card' + (ready ? ' is-ready' : '')}>
            <div className="claim-card-head">
              <span
                className={'claim-card-ic ' + (ready ? 'tone-walk' : 'tone-feed')}
                aria-hidden="true"
              >
                <Icon name={ready ? 'check' : 'clip'} size={15} />
              </span>
              <div className="claim-card-copy">
                <b>{claim.visitType}</b>
                <Note>{facts}</Note>
              </div>
              <span className={'claim-status ' + (ready ? 'is-ready' : 'is-draft')}>
                {ready ? 'Ready' : 'Draft'}
              </span>
            </div>
            <div className="claim-card-line">
              <span>
                {readiness.ready} of {readiness.total} ready
              </span>
              <span>{pct}%</span>
            </div>
            <div
              className="prog claim-prog"
              role="progressbar"
              aria-label="Claim items ready"
              aria-valuemin={0}
              aria-valuemax={readiness.total}
              aria-valuenow={readiness.ready}
            >
              <i style={{ width: pct + '%' }} />
            </div>
            <div className="claim-chips">
              <span className={'claim-chip ' + (missing ? 'todo' : 'done')}>
                <Icon name={missing ? 'circle' : 'check'} size={11} />
                {missing
                  ? missing + (missing === 1 ? ' item to add' : ' items to add')
                  : 'All items in'}
              </span>
              <span className={'claim-chip ' + (left !== null && left < 0 ? 'late' : 'time')}>
                <Icon name="clock" size={11} />
                {left === null
                  ? 'No date yet'
                  : left < 0
                    ? 'Window closed'
                    : left + (left === 1 ? ' day left' : ' days left')}
              </span>
            </div>
            <div className="claim-card-foot">
              <Button
                type="button"
                variant="ghost"
                className="claim-card-del"
                aria-label={'Delete ' + claim.visitType + ' claim'}
                onClick={() => remove(claim)}
              >
                Delete
              </Button>
              <Button
                type="button"
                className="claim-card-open"
                onClick={() => setEditing(claim.id)}
              >
                Open claim
              </Button>
            </div>
          </Card>
        )
      })}

      <Note>
        Claims save on this phone. With PetLyfe Care, they also save in the cloud. Send the claim to
        your insurer yourself: PetLyfe does not send it.
      </Note>
    </>
  )
}
