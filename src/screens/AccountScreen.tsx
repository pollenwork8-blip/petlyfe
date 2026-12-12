import { useState, type FormEvent } from 'react'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { Field, Input } from '../components/ui/Field'
import { FormActions, FormCard } from '../components/ui/FormCard'
import { Logo } from '../components/ui/Logo'
import { Segmented } from '../components/ui/Segmented'
import { SectionTitle } from '../components/ui/SectionTitle'
import { Note } from '../components/ui/Tag'
import { useToast } from '../components/ui/Toast'
import { Toggle } from '../components/ui/Toggle'
import { formatAddress } from '../lib/address'
import { setForumMemberAddress } from '../lib/community'
import { formText } from '../lib/file'
import { haptic, setHapticsEnabled } from '../lib/haptics'
import { petName } from '../lib/pet'
import { STORAGE_KEY, TAB_KEY } from '../lib/storage'
import { usePet } from '../store/PetStore'
import type { Theme } from '../types'
import { BackupCard } from './account/BackupCard'
import { BillingCard } from './account/BillingCard'
import { BlockedPeople } from './account/BlockedPeople'
import { PlusCard } from './account/PlusCard'
import { PushCard } from './account/PushCard'
import { ReminderEmailCard } from './account/ReminderEmailCard'

const THEMES: { value: Theme; label: string }[] = [
  { value: 'auto', label: 'Auto' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
]

type AccountScreenProps = { email: string; onSignOut: () => void }

export function AccountScreen({ email, onSignOut }: AccountScreenProps) {
  const { state, session, update, signOut } = usePet()
  const { notify } = useToast()
  const [editing, setEditing] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const account = state.acct

  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const address = {
      street: formText(data, 'street').trim(),
      suburb: formText(data, 'suburb').trim(),
      city: formText(data, 'city').trim(),
      province: formText(data, 'province').trim(),
      postal: formText(data, 'postal').trim(),
    }
    update((draft) => {
      draft.acct.owner = formText(data, 'owner')
      draft.acct.email = formText(data, 'email')
      draft.acct.phone = formText(data, 'phone')
      draft.acct.address = address
    })
    // Keep the estate group's membership in step with the account address.
    setForumMemberAddress(session ?? '', formatAddress(address))
    setEditing(false)
    notify('Account saved')
  }

  const reset = () => {
    if (!confirming) {
      setConfirming(true)
      return
    }
    localStorage.removeItem(STORAGE_KEY)
    localStorage.removeItem(TAB_KEY)
    signOut()
    location.reload()
  }

  return (
    <>
      <SectionTitle>Account</SectionTitle>
      <Card>
        <div className="row">
          <div>
            <div className="k">Signed in as</div>
            <div className="v" style={{ fontSize: 14 }}>
              {email}
            </div>
          </div>
          <Button variant="ghost" type="button" onClick={onSignOut}>
            Sign out
          </Button>
        </div>
        <div style={{ marginTop: 10 }}>
          <div className="k">Pet Friends username</div>
          <div className="v" style={{ fontSize: 14 }}>
            {account.username ? '@' + account.username : 'Not set yet'}
          </div>
          {account.username ? <Note>Usernames are permanent.</Note> : null}
        </div>
      </Card>
      <FormCard
        title="Your details"
        action="Edit"
        open={editing}
        onOpen={() => setEditing(true)}
        summary={
          <>
            <div className="v" style={{ fontSize: 14 }}>
              {account.owner || 'Owner name not set'}
            </div>
            <Note>
              {[account.phone, formatAddress(account.address)].filter(Boolean).join(' · ') ||
                'No phone or address yet'}
            </Note>
          </>
        }
      >
        <form onSubmit={save}>
          <Field label="Owner name">
            <Input name="owner" defaultValue={account.owner} autoComplete="name" />
          </Field>
          <Field label="Email">
            <Input name="email" type="email" defaultValue={account.email} autoComplete="email" />
          </Field>
          <Field label="Phone">
            <Input name="phone" type="tel" defaultValue={account.phone} autoComplete="tel" />
          </Field>
          <Field label="Street address">
            <Input
              name="street"
              defaultValue={account.address.street}
              placeholder="14 Elm Street"
              autoComplete="address-line1"
            />
          </Field>
          <Field label="Suburb">
            <Input
              name="suburb"
              defaultValue={account.address.suburb}
              placeholder="Bryanston"
              autoComplete="address-line2"
            />
          </Field>
          <Field label="City / town">
            <Input
              name="city"
              defaultValue={account.address.city}
              placeholder="Johannesburg"
              autoComplete="address-level2"
            />
          </Field>
          <Field label="Province">
            <Input
              name="province"
              defaultValue={account.address.province}
              placeholder="Gauteng"
              autoComplete="address-level1"
            />
          </Field>
          <Field label="Postal code">
            <Input
              name="postal"
              defaultValue={account.address.postal}
              placeholder="2191"
              inputMode="numeric"
              autoComplete="postal-code"
            />
          </Field>
          <FormActions onCancel={() => setEditing(false)}>
            <Button type="submit">Save account</Button>
          </FormActions>
        </form>
      </FormCard>

      <SectionTitle>PetLyfe Plus</SectionTitle>
      <PlusCard />

      <SectionTitle>Notifications</SectionTitle>
      <Card style={{ paddingTop: 4 }}>
        <Toggle
          label="Location alerts"
          description={`Get notified when ${petName(state.pet)} moves`}
          on={account.alerts}
          onToggle={() => update((draft) => { draft.acct.alerts = !draft.acct.alerts })}
        />
        <Toggle
          label="Leaves home area"
          description="Alert when outside the safe zone"
          on={account.geofence}
          onToggle={() => update((draft) => { draft.acct.geofence = !draft.acct.geofence })}
        />
        <Toggle
          label="Vaccine reminders"
          description="Remind me before a vaccination is due"
          on={account.reminders}
          onToggle={() => update((draft) => { draft.acct.reminders = !draft.acct.reminders })}
        />
      </Card>

      <PushCard />

      <ReminderEmailCard
        onOpenPlus={() =>
          document.getElementById('plus')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
        }
      />

      <BlockedPeople />

      <SectionTitle>Appearance</SectionTitle>
      <Card>
        <Segmented
          options={THEMES}
          value={account.theme}
          onChange={(theme) => update((draft) => { draft.acct.theme = theme })}
        />
      </Card>

      <SectionTitle>Feedback</SectionTitle>
      <Card style={{ paddingTop: 4 }}>
        <Toggle
          label="Haptic feedback"
          description="A short buzz when you tap a control, on phones that support it"
          on={account.haptics !== false}
          onToggle={() => {
            const next = account.haptics === false
            update((draft) => {
              draft.acct.haptics = next
            })
            setHapticsEnabled(next)
            if (next) haptic()
          }}
        />
      </Card>

      <SectionTitle>Purchases</SectionTitle>
      <BillingCard />

      <SectionTitle>Data</SectionTitle>
      <BackupCard />
      <Card>
        <div style={{ marginTop: 8 }}>
          <Button variant="ghost" style={{ color: 'var(--danger)' }} onClick={reset}>
            {confirming ? 'Tap again to confirm reset' : 'Reset all data'}
          </Button>
        </div>
      </Card>

      <div className="brand-foot">
        <a className="brand-link" href="/home.html">
          <Logo height={26} />
          <span className="sr-only">About PetLyfe</span>
        </a>
      </div>
    </>
  )
}
