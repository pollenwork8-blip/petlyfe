import { useEffect, useRef, useState, type FormEvent } from 'react'
import { AddressFields } from '../components/ui/AddressFields'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { Field, Input } from '../components/ui/Field'
import { FoundingBadge } from '../components/ui/FoundingBadge'
import { FormActions, FormCard } from '../components/ui/FormCard'
import { Logo } from '../components/ui/Logo'
import { Segmented } from '../components/ui/Segmented'
import { SectionTitle } from '../components/ui/SectionTitle'
import { Note } from '../components/ui/Tag'
import { useToast } from '../components/ui/Toast'
import { Toggle } from '../components/ui/Toggle'
import { formatAddress } from '../lib/address'
import { cloudUser } from '../lib/auth'
import { useFounding } from '../lib/founding'
import { setForumMemberAddress, setMemberPhoto, useCommunity } from '../lib/community'
import { LISTINGS_OPEN } from '../lib/listing'
import { formText, readAvatar } from '../lib/file'
import { haptic, setHapticsEnabled } from '../lib/haptics'
import { petName } from '../lib/pet'
import { usePlan } from '../lib/plus'
import { clearDeviceData } from '../lib/storage'
import { normalizeUsername, USERNAME_HINT } from '../lib/username'
import { usePet } from '../store/PetStore'
import type { Address, Theme } from '../types'
import { BackupCard } from './account/BackupCard'
import { BillingCard } from './account/BillingCard'
import { BlockedPeople } from './account/BlockedPeople'
import { CareCard } from './account/CareCard'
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
  { id: 'care', label: 'Care' },
  { id: 'account-alerts', label: 'Alerts' },
  { id: 'account-app', label: 'App' },
  { id: 'account-payments', label: 'Billing' },
  { id: 'account-data', label: 'Data' },
]

const jumpTo = (id: string) => {
  const target = document.getElementById(id)
  if (!target) return
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  target.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' })
}

type AccountScreenProps = {
  email: string
  onSignOut: () => void
  /** Open the short walkthrough again from the App section. */
  onStartTour?: (mode: 'pet' | 'business') => void
  /** A section to open on arrival, e.g. Billing from the profile. */
  target?: string | null
  onTargetDone?: () => void
}

export function AccountScreen({
  email,
  onSignOut,
  onStartTour,
  target,
  onTargetDone,
}: AccountScreenProps) {
  const { state, session, update, signOut, resetAccountOnline, changeUsername } = usePet()
  const { notify } = useToast()
  const community = useCommunity()
  const plan = usePlan()
  const care = plan.ready && plan.active
  const founding = useFounding()
  const [editing, setEditing] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [confirmingOnline, setConfirmingOnline] = useState(false)
  const [resettingOnline, setResettingOnline] = useState(false)
  const [cloud, setCloud] = useState(false)
  const [address, setAddress] = useState<Address>(state.acct.address)
  const [renaming, setRenaming] = useState(false)
  const [nameDraft, setNameDraft] = useState('')
  const [nameError, setNameError] = useState<string | null>(null)
  const [nameSaving, setNameSaving] = useState(false)
  const [photoBusy, setPhotoBusy] = useState(false)
  const photoInput = useRef<HTMLInputElement>(null)
  const myProfile = community.userId ? community.profiles[community.userId] : undefined
  const myPhoto = myProfile?.photo ?? ''

  useEffect(() => {
    let live = true
    void cloudUser().then((user) => {
      if (live) setCloud(Boolean(user))
    })
    return () => {
      live = false
    }
  }, [])

  // A link from another screen can open one section directly, such as Billing.
  // Repeat the scroll while the cards above settle, then clear the target.
  useEffect(() => {
    if (!target) return
    const timers = [
      window.setTimeout(() => jumpTo(target), 0),
      window.setTimeout(() => jumpTo(target), 450),
      window.setTimeout(() => {
        jumpTo(target)
        onTargetDone?.()
      }, 1000),
    ]
    return () => timers.forEach((timer) => window.clearTimeout(timer))
    // The target is set once when the screen opens; the callback is not a trigger.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target])
  const account = state.acct
  const initial = (account.owner || email).trim().charAt(0).toUpperCase()

  const openEdit = () => {
    setAddress(account.address)
    setEditing(true)
  }

  const openRename = () => {
    setNameDraft(account.username)
    setNameError(null)
    setRenaming(true)
  }

  const savePhoto = async (file: File | null) => {
    if (!file || photoBusy) return
    setPhotoBusy(true)
    const photo = await readAvatar(file)
    if (!photo) {
      setPhotoBusy(false)
      notify('Could not read that picture. Choose a JPG or PNG image and try again.')
      return
    }
    const ok = await setMemberPhoto(photo)
    setPhotoBusy(false)
    notify(
      ok
        ? 'Profile picture saved'
        : 'Could not save your profile picture. Check your connection and try again.',
    )
  }

  const removePhoto = async () => {
    if (photoBusy || !myPhoto) return
    setPhotoBusy(true)
    const ok = await setMemberPhoto('')
    setPhotoBusy(false)
    notify(
      ok
        ? 'Profile picture removed'
        : 'Could not remove your profile picture. Check your connection and try again.',
    )
  }

  const saveUsername = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (normalizeUsername(nameDraft) === account.username) {
      setRenaming(false)
      return
    }
    setNameSaving(true)
    const result = await changeUsername(nameDraft)
    setNameSaving(false)
    if (!result.ok) {
      setNameError(
        result.reason === 'taken'
          ? 'That username is already taken.'
          : result.reason === 'offline'
            ? 'Connect to the internet to change your username.'
            : result.reason === 'missing'
              ? 'Choose a username in Friends first, then change it here.'
              : 'That username isn’t valid — check the rules below.',
      )
      return
    }
    setRenaming(false)
    setNameError(null)
    notify('Username changed to @' + result.username)
  }

  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const nextAddress = {
      street: address.street.trim(),
      suburb: address.suburb.trim(),
      city: address.city.trim(),
      province: address.province.trim(),
      postal: address.postal.trim(),
    }
    update((draft) => {
      draft.acct.owner = formText(data, 'owner')
      draft.acct.email = formText(data, 'email')
      draft.acct.phone = formText(data, 'phone')
      draft.acct.address = nextAddress
    })
    // Keep the estate group's membership in step with the account address.
    if (session) setForumMemberAddress(session, formatAddress(nextAddress))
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
      notify('Could not reset your cloud copy. Check your connection and try again.')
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
            {myPhoto ? <img src={myPhoto} alt="" /> : initial || '?'}
          </span>
          <div className="acct-who">
            <b>{account.owner || 'Your account'}</b>
            <Note>{email}</Note>
          </div>
          <Button variant="ghost" type="button" onClick={onSignOut}>
            Sign out
          </Button>
        </div>
        {community.userId && (
          <div className="acct-photo-row">
            <div>
              <b>Profile picture</b>
              <Note>Shows beside your Friends posts and comments.</Note>
            </div>
            <div className="acct-photo-actions">
              <input
                ref={photoInput}
                type="file"
                accept="image/*"
                hidden
                onChange={(event) => {
                  const file = event.target.files?.[0] ?? null
                  event.target.value = ''
                  void savePhoto(file)
                }}
              />
              <Button
                type="button"
                variant="ghost"
                disabled={photoBusy}
                onClick={() => photoInput.current?.click()}
              >
                {photoBusy ? 'Saving…' : myPhoto ? 'Change photo' : 'Add photo'}
              </Button>
              {myPhoto && (
                <Button
                  type="button"
                  variant="ghost"
                  disabled={photoBusy}
                  onClick={() => void removePhoto()}
                >
                  Remove
                </Button>
              )}
            </div>
          </div>
        )}
        {founding.no !== null && (
          <p className="acct-founding">
            <FoundingBadge label="Founding member" />
            <span>No. {founding.no} of 30</span>
          </p>
        )}
        <div className="facts acct-meta">
          <div className="fact">
            <span className="k">Pet Friends</span>
            <span className="fact-v">
              {account.username ? '@' + account.username : 'Not set yet'}
            </span>
          </div>
        </div>
        {account.username ? (
          renaming ? (
            <form className="acct-rename" onSubmit={saveUsername}>
              <div className="fb-handle">
                <span>@</span>
                <input
                  value={nameDraft}
                  onChange={(event) => {
                    setNameDraft(event.target.value.replace(/[^a-zA-Z0-9_]/g, '').slice(0, 20))
                    setNameError(null)
                  }}
                  placeholder="biscuits_dad"
                  aria-label="New Pet Friends username"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  maxLength={20}
                  autoFocus
                />
              </div>
              {nameError && (
                <p className="fb-error" role="alert">
                  {nameError}
                </p>
              )}
              <div className="acct-rename-actions">
                <Button
                  variant="ghost"
                  type="button"
                  disabled={nameSaving}
                  onClick={() => setRenaming(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={normalizeUsername(nameDraft).length < 3 || nameSaving}
                >
                  {nameSaving ? 'Saving…' : 'Save username'}
                </Button>
              </div>
              <Note>{USERNAME_HINT} Your old username becomes free for others.</Note>
            </form>
          ) : (
            <div className="acct-rename-row">
              <Note>Your username shows on your posts and comments.</Note>
              <Button variant="ghost" type="button" onClick={openRename}>
                Change username
              </Button>
            </div>
          )
        ) : null}
      </Card>

      <div id="account-details" className="jump-target">
        <FormCard
          title="Your details"
          action="Edit"
          open={editing}
          onOpen={openEdit}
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
              <Input name="email" type="email" inputMode="email" defaultValue={account.email} autoComplete="email" />
            </Field>
            <Field label="Phone">
              <Input name="phone" type="tel" inputMode="tel" defaultValue={account.phone} autoComplete="tel" />
            </Field>
            <AddressFields value={address} onChange={setAddress} />
            <FormActions onCancel={() => setEditing(false)}>
              <Button type="submit">Save account</Button>
            </FormActions>
          </form>
        </FormCard>
      </div>

      <div id="care" className="jump-target">
        <SectionTitle>PetLyfe Care</SectionTitle>
        <CareCard />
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

        <PushCard onOpenCare={() => jumpTo('care')} />

        <ReminderEmailCard onOpenCare={() => jumpTo('care')} />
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
        {(LISTINGS_OPEN || account.kind !== 'business') && (
          <Card>
            <div className="k">Walkthrough</div>
            <Note>A quick tour of Home, Pet and Friends. Open it again any time.</Note>
            <div style={{ marginTop: 10 }}>
              <Button
                variant="ghost"
                type="button"
                onClick={() => onStartTour?.(account.kind === 'business' ? 'business' : 'pet')}
              >
                Open walkthrough
              </Button>
            </div>
          </Card>
        )}
      </div>

      <div id="account-payments" className="jump-target">
        <SectionTitle>Billing</SectionTitle>
        <BillingCard />
      </div>

      <div id="account-data" className="jump-target">
        <SectionTitle>Data</SectionTitle>
        <BackupCard />
        <Card className="acct-danger">
          <div className="k">Reset this device</div>
          <Note>
            {care
              ? 'This deletes your pet’s records, photos and settings on this device. It also signs you out. Your cloud copy stays safe. Sign in again to get it back.'
              : 'This deletes your pet’s records, photos and settings on this device. It also signs you out. Without PetLyfe Care, there is no cloud copy to get back.'}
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
        {cloud && care && (
          <Card className="acct-danger">
            <div className="k">Reset your cloud copy</div>
            <Note>
              This blanks your cloud copy too. Your phone and any other device start again at the
              first step. This cannot be undone.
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
                  {resettingOnline ? 'Resetting…' : 'Reset everything in the cloud'}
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
                  Reset cloud copy
                </Button>
              </div>
            )}
          </Card>
        )}
        <Card>
          <div className="k">Delete your account</div>
          <Note>
            To delete your account and everything saved with it, email{' '}
            <a href="mailto:care@petlyfe.co.za">care@petlyfe.co.za</a> from the address your
            account uses. Without PetLyfe Care, your records exist only on this device, so
            resetting this device removes them.
          </Note>
        </Card>
      </div>

      <div className="brand-foot">
        <a className="brand-link" href="/">
          <Logo height={26} />
          <span className="sr-only">About PetLyfe</span>
        </a>
        <p className="acct-legal">
          <a href="/privacy">Privacy</a>
          <span aria-hidden="true"> · </span>
          <a href="/terms">Terms</a>
          <span aria-hidden="true"> · </span>
          <a href="/cookies">Cookies</a>
        </p>
      </div>
    </>
  )
}
