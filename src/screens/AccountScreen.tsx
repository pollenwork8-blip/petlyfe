import { useEffect, useState, type FormEvent } from 'react'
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
import { cloudUser } from '../lib/auth'
import { setForumMemberAddress } from '../lib/community'
import { formText } from '../lib/file'
import { haptic, setHapticsEnabled } from '../lib/haptics'
import { petName } from '../lib/pet'
import { clearDeviceData } from '../lib/storage'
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

// One chip per section, so the long page can be reached without a long scroll.
const JUMP = [
  { id: 'account-details', label: 'Details' },
  { id: 'plus', label: 'Plus' },
  { id: 'account-alerts', label: 'Alerts' },
  { id: 'account-app', label: 'App' },
  { id: 'account-payments', label: 'Payments' },
  { id: 'account-data', label: 'Data' },
]

const jumpTo = (id: string) => {
  const target = document.getElementById(id)
  if (!target) return
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  target.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' })
}

type AccountScreenProps = { email: string; onSignOut: () => void }

export function AccountScreen({ email, onSignOut }: AccountScreenProps) {
  const { state, session, update, signOut, resetAccountOnline } = usePet()
  const { notify } = useToast()
  const [editing, setEditing] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [confirmingOnline, setConfirmingOnline] = useState(false)
  const [resettingOnline, setResettingOnline] = useState(false)
  const [cloud, setCloud] = useState(false)

  useEffect(() => {
    let live = true
    void cloudUser().then((user) => {
      if (live) setCloud(Boolean(user))
    })
    return () => {
      live = false
    }
  }, [])
  const account = state.acct
  const initial = (account.owner || email).trim().charAt(0).toUpperCase()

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
    clearDeviceData()
    signOut()
    location.reload()
  }

  const resetOnline = async () => {
    if (resettingOnline) return
    setResettingOnline(true)
    const ok = await resetAccountOnline()
    if (!ok) {
      setResettingOnline(false)
      notify('Could not reset your account online. Check your connection and try again.')
    }
  }

  return (
    <>
      <SectionTitle>Account</SectionTitle>

      <div className="jump" role="group" aria-label="Jump to a section">
        {JUMP.map((item) => (
          <button key={item.id} type="button" className="jump-chip" onClick={() => jumpTo(item.id)}>
            {item.label}
          </button>
        ))}
      </div>

      <Card className="acct-hero">
        <div className="acct-id">
          <span className="av acct-av" aria-hidden="true">
            {initial || '?'}
          </span>
          <div className="acct-who">
            <b>{account.owner || 'Your account'}</b>
            <Note>{email}</Note>
          </div>
          <Button variant="ghost" type="button" onClick={onSignOut}>
            Sign out
          </Button>
        </div>
        <div className="facts acct-meta">
          <div className="fact">
            <span className="k">Pet Friends</span>
            <span className="fact-v">
              {account.username ? '@' + account.username : 'Not set yet'}
            </span>
          </div>
        </div>
        {account.username ? <Note>Usernames are permanent.</Note> : null}
      </Card>

      <div id="account-details" className="jump-target">
        <FormCard
          title="Your details"
          action="Edit"
          open={editing}
          onOpen={() => setEditing(true)}
          summary={
            <div className="facts" style={{ marginTop: 10 }}>
              <div className="fact">
                <span className="k">Owner name</span>
                <span className="fact-v">{account.owner || 'Not set'}</span>
              </div>
              <div className="fact">
                <span className="k">Email</span>
                <span className="fact-v">{account.email || email}</span>
              </div>
              <div className="fact">
                <span className="k">Phone</span>
                <span className="fact-v">{account.phone || 'Not set'}</span>
              </div>
              <div className="fact">
                <span className="k">Address</span>
                <span className="fact-v">{formatAddress(account.address) || 'Not set'}</span>
              </div>
            </div>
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
      </div>

      <div id="plus" className="jump-target">
        <SectionTitle>PetLyfe Plus</SectionTitle>
        <PlusCard />
      </div>

      <div id="account-alerts" className="jump-target">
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

        <ReminderEmailCard onOpenPlus={() => jumpTo('plus')} />
      </div>

      <BlockedPeople />

      <div id="account-app" className="jump-target">
        <SectionTitle>App</SectionTitle>
        <Card>
          <div className="k">Theme</div>
          <Segmented
            options={THEMES}
            value={account.theme}
            onChange={(theme) => update((draft) => { draft.acct.theme = theme })}
          />
          <div style={{ marginTop: 12 }}>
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
          </div>
        </Card>
      </div>

      <div id="account-payments" className="jump-target">
        <SectionTitle>Purchases</SectionTitle>
        <BillingCard />
      </div>

      <div id="account-data" className="jump-target">
        <SectionTitle>Data</SectionTitle>
        <BackupCard />
        <Card className="acct-danger">
          <div className="k">Reset this device</div>
          <Note>
            This deletes your pet’s records, photos and settings on this device. It also signs
            you out. Your account stays online. Sign in again to get it back.
          </Note>
          {confirming ? (
            <div className="row" style={{ justifyContent: 'flex-start', flexWrap: 'wrap' }}>
              <Button variant="ghost" type="button" onClick={() => setConfirming(false)}>
                Keep my data
              </Button>
              <Button
                variant="ghost"
                type="button"
                style={{
                  color: 'var(--danger)',
                  background: 'color-mix(in srgb, var(--danger) 14%, transparent)',
                }}
                onClick={() => reset()}
              >
                Reset everything
              </Button>
            </div>
          ) : (
            <div style={{ marginTop: 10 }}>
              <Button
                variant="ghost"
                type="button"
                style={{ color: 'var(--danger)' }}
                onClick={() => setConfirming(true)}
              >
                Reset all data
              </Button>
            </div>
          )}
        </Card>
        {cloud && (
          <Card className="acct-danger">
            <div className="k">Reset your account online</div>
            <Note>
              This blanks your online copy too. Your phone and any other device start again at
              the first step. This cannot be undone.
            </Note>
            {confirmingOnline ? (
              <div className="row" style={{ justifyContent: 'flex-start', flexWrap: 'wrap' }}>
                <Button
                  variant="ghost"
                  type="button"
                  disabled={resettingOnline}
                  onClick={() => setConfirmingOnline(false)}
                >
                  Keep my data
                </Button>
                <Button
                  variant="ghost"
                  type="button"
                  disabled={resettingOnline}
                  style={{
                    color: 'var(--danger)',
                    background: 'color-mix(in srgb, var(--danger) 14%, transparent)',
                  }}
                  onClick={() => void resetOnline()}
                >
                  {resettingOnline ? 'Resetting…' : 'Reset everything online'}
                </Button>
              </div>
            ) : (
              <div style={{ marginTop: 10 }}>
                <Button
                  variant="ghost"
                  type="button"
                  style={{ color: 'var(--danger)' }}
                  onClick={() => setConfirmingOnline(true)}
                >
                  Reset account online
                </Button>
              </div>
            )}
          </Card>
        )}
      </div>

      <div className="brand-foot">
        <a className="brand-link" href="/">
          <Logo height={26} />
          <span className="sr-only">About PetLyfe</span>
        </a>
      </div>
    </>
  )
}
