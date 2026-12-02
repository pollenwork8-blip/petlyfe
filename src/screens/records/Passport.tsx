import { useState, type FormEvent } from 'react'
import { Button, LinkButton } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Empty } from '../../components/ui/Empty'
import { Field, Input, Textarea } from '../../components/ui/Field'
import { FormActions, FormCard } from '../../components/ui/FormCard'
import { SectionTitle } from '../../components/ui/SectionTitle'
import { formText } from '../../lib/file'
import { wa } from '../../lib/format'
import { Icon } from '../../lib/icons'
import { hasPetProfile } from '../../lib/pet'
import { passportText } from '../../lib/records'
import { usePet } from '../../store/PetStore'

type PassportProps = { onOpenProfile: () => void }

export function Passport({ onOpenProfile }: PassportProps) {
  const { state, update } = usePet()
  const [copied, setCopied] = useState(false)
  const [editing, setEditing] = useState(false)
  const ready = hasPetProfile(state.pet)
  const text = passportText(state)

  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    update((draft) => {
      draft.pet.microchip = formText(data, 'chip')
      draft.extra = {
        vet: formText(data, 'vet'),
        vp: formText(data, 'vp'),
        ec: formText(data, 'ec'),
        ep: formText(data, 'ep'),
      }
    })
    setEditing(false)
  }

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
    }
  }

  if (!ready) {
    return (
      <>
        <SectionTitle>Vet &amp; kennel passport</SectionTitle>
        <Card>
          <Empty
            icon="clip"
            title="Passport needs a pet profile"
            hint="Add your pet’s name and birthday, then build the passport from your records."
            action={
              <Button type="button" onClick={onOpenProfile}>
                Add your pet
              </Button>
            }
          />
        </Card>
      </>
    )
  }

  return (
    <>
      <SectionTitle>Vet &amp; kennel passport</SectionTitle>
      <FormCard
        title="Passport details"
        action="Edit"
        open={editing}
        onOpen={() => setEditing(true)}
        detail={
          <>
            <Textarea rows={7} readOnly value={text} style={{ marginTop: 8 }} />
            <div className="row" style={{ marginTop: 8 }}>
              <LinkButton href={wa(text)}>Share on WhatsApp</LinkButton>
              <Button variant="ghost" onClick={copy}>
                {copied ? (
                  <>
                    <Icon name="check" size={13} /> Copied
                  </>
                ) : (
                  'Copy'
                )}
              </Button>
            </div>
          </>
        }
      >
        <form onSubmit={save}>
          <Field label="Microchip no.">
            <Input name="chip" defaultValue={state.pet.microchip ?? ''} inputMode="numeric" />
          </Field>
          <div className="grid">
            <Field label="Vet">
              <Input name="vet" defaultValue={state.extra.vet ?? ''} />
            </Field>
            <Field label="Vet phone">
              <Input name="vp" type="tel" defaultValue={state.extra.vp ?? ''} />
            </Field>
            <Field label="Emergency contact">
              <Input name="ec" defaultValue={state.extra.ec ?? ''} />
            </Field>
            <Field label="Emergency phone">
              <Input name="ep" type="tel" defaultValue={state.extra.ep ?? ''} />
            </Field>
          </div>
          <FormActions onCancel={() => setEditing(false)}>
            <Button type="submit">Build passport</Button>
          </FormActions>
        </form>
      </FormCard>
    </>
  )
}
