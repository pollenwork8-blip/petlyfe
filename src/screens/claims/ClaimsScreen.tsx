import { useState } from 'react'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Empty } from '../../components/ui/Empty'
import { SectionTitle } from '../../components/ui/SectionTitle'
import { Note, Tag } from '../../components/ui/Tag'
import { useToast } from '../../components/ui/Toast'
import { amountOf, claimDaysLeft, claimReadiness, missingRules, newClaim } from '../../lib/claimRules'
import { fmt } from '../../lib/format'
import { hasPetProfile } from '../../lib/pet'
import { usePet } from '../../store/PetStore'
import type { Claim } from '../../types'
import { ClaimEditor } from './ClaimEditor'

/** Claims for the pet on screen: drafts to finish, and packets ready to send. */
export function ClaimsScreen() {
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

      <Card>
        <div className="row">
          <div className="claim-intro">
            <b>Prepare an insurance claim</b>
            <Note>
              {named ? pet.name.trim() : 'Add your pet first'} · a checklist of what the insurer
              asks for, saved on this device.
            </Note>
          </div>
          <Button type="button" onClick={start}>
            Start
          </Button>
        </div>
      </Card>

      {claims.length === 0 && (
        <Card>
          <Empty
            icon="shield"
            title="No claims yet"
            hint="Start a claim at the vet, save it as a draft, and finish it at home."
            action={
              <Button type="button" onClick={start}>
                Prepare insurance claim
              </Button>
            }
          />
        </Card>
      )}

      {claims.map((claim) => {
        const readiness = claimReadiness(claim)
        const left = claimDaysLeft(claim)
        const missing = missingRules(claim).length
        return (
          <Card key={claim.id}>
            <div className="row">
              <b>{claim.visitType}</b>
              <Tag warn={claim.status !== 'ready'}>{claim.status === 'ready' ? 'Ready' : 'Draft'}</Tag>
            </div>
            <Note>
              {[
                claim.treatmentDate ? fmt(claim.treatmentDate) : 'No treatment date',
                claim.insurer || 'No insurer yet',
                amountOf(claim) ? 'R' + amountOf(claim).toFixed(2) : 'No amount',
              ].join(' · ')}
            </Note>
            <div className="prog" style={{ marginTop: 8 }}>
              <i
                style={{
                  width:
                    (readiness.total ? Math.round((readiness.ready / readiness.total) * 100) : 100) +
                    '%',
                }}
              />
            </div>
            <Note>
              {readiness.ready} of {readiness.total} required items ready
              {missing ? ' · ' + missing + ' still missing' : ' · all in'}
              {left === null ? '' : left < 0 ? ' · window closed' : ' · ' + left + ' days left'}
            </Note>
            <div className="row" style={{ marginTop: 8 }}>
              <Button type="button" variant="ghost" onClick={() => setEditing(claim.id)}>
                Open claim
              </Button>
              <Button
                type="button"
                variant="ghost"
                aria-label="Delete claim"
                onClick={() => remove(claim)}
              >
                Delete
              </Button>
            </div>
          </Card>
        )
      })}

      <Note>
        A claim saves on this phone. With PetLyfe Care, it is saved in the cloud and opens on your
        other phone when you sign in there. Send the packet to your insurer yourself: PetLyfe does
        not send claims for you.
      </Note>
    </>
  )
}
