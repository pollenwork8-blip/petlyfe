import { useEffect, useRef, useState } from 'react'
import { Icon, type IconName } from '../../lib/icons'
import { SHOP_ENABLED } from '../../lib/shop'
import { Button } from './Button'
import { useToast } from './Toast'

export type WalkthroughMode = 'pet' | 'business'

/** The screens the tour can open for a curious tap. */
type TourTab = 'neighbourhood' | 'market' | 'claims'

type Step = {
  icon: IconName
  kicker: string
  title: string
  body: string
  /** Short feature lines that tell the user what is inside. */
  highlights?: string[]
  /** A part of the screen to keep bright while this step is shown. */
  target?: string
  /** A warm colour splash for the Friends step and the final step. */
  tone?: 'friends' | 'party'
  /** A button that closes the tour and opens a screen. */
  action?: { label: string; tab: TourTab }
}

function stepsFor(mode: WalkthroughMode, petName: string): Step[] {
  if (mode === 'business') {
    return [
      {
        icon: 'sparkle',
        kicker: 'Welcome',
        tone: 'party',
        title: 'Your business account is ready!',
        body: 'Here is a quick look at how PetLyfe helps pet owners find you and stay in touch.',
        highlights: [
          'Your home is the Market',
          'Friends is open to your business too',
          'Replay this tour in Account',
        ],
      },
      {
        icon: 'store',
        kicker: 'Market',
        title: 'List your business in the Market',
        body: 'Pay for a listing month, then add your services, areas and photos. PetLyfe reviews your card before it goes live.',
        target: '[data-tour="market"]',
        highlights: ['Pet owners browse and book for free', 'PetLyfe checks every listing'],
      },
      {
        icon: 'users',
        kicker: 'Friends',
        tone: 'friends',
        title: 'Meet the local pet community',
        body: 'Choose a username, then share photos of your work, answer questions and join an estate group.',
        target: '[data-tour="neighbourhood"]',
        highlights: ['Open timeline for every account', 'Estate groups and upcoming events', 'Pet-friendly parks and cafés'],
        action: { label: 'Open Friends', tab: 'neighbourhood' },
      },
      {
        icon: 'user',
        kicker: 'Shortcuts',
        title: 'Two handy shortcuts at the top',
        body: 'The wallet opens your Budget. The person icon opens Account for alerts, theme and this tour.',
        target: '.head-right',
      },
      {
        icon: 'sparkle',
        kicker: 'All set',
        tone: 'party',
        title: 'You’re ready to go!',
        body: 'Open Friends to meet local pet people, or start on your Market listing.',
        highlights: ['Friends: share photos and comment', 'Account: replay this tour any time'],
        action: { label: 'Open Friends', tab: 'neighbourhood' },
      },
    ]
  }
  const steps: Step[] = [
    {
      icon: 'sparkle',
      kicker: 'Welcome',
      tone: 'party',
      title: petName + ' is ready!',
      body: 'Your pet’s profile and care plan are set. Here is a quick look at what PetLyfe can do.',
      highlights: [
        'Care tasks and reminders',
        'Insurance claims with a document checklist',
        'Friends and local events',
      ],
    },
    {
      icon: 'track',
      kicker: 'Activity',
      title: 'Today’s care lives on Activity',
      body: 'Tick off meals, meds and walks as you go. Ticks stay filled until midnight.',
      target: '.today-card',
      highlights: ['Today’s log, calendar and weekly plan', 'Care streak on the Today card'],
    },
    {
      icon: 'users',
      kicker: 'Friends',
      tone: 'friends',
      title: 'Meet your pet neighbours',
      body: 'Choose a username, then post photos, like and comment. Join your estate group and find pet friendly places too.',
      target: '[data-tour="neighbourhood"]',
      highlights: [
        'Open timeline for every account',
        'Upcoming events and estate groups',
        'Pet-friendly parks and cafés',
      ],
      action: { label: 'Open Friends', tab: 'neighbourhood' },
    },
    {
      icon: 'paw',
      kicker: 'Pet',
      title: 'Everything about ' + petName + ' in one place',
      body: 'Open Pet for the profile, vaccine book, health timeline and insurance claims.',
      target: '[data-tour="pet"]',
      highlights: ['Vaccines, records and care reminders', 'Vet and kennel passport'],
    },
    {
      icon: 'shield',
      kicker: 'Insurance',
      title: 'Prepare insurance claims step by step',
      body: 'Open Claims from Pet to start a claim. Add the visit details and tick off each document the claim needs.',
      target: '[data-tour="pet"]',
      highlights: [
        'A checklist of the documents a claim needs',
        'See what is still missing and how many days are left',
        'Export a PDF packet with your saved photos',
      ],
      action: { label: 'Open Claims', tab: 'claims' },
    },
    {
      icon: 'shop',
      kicker: 'Shop',
      title: 'The PetLyfe Shop opens soon',
      body: 'Pet food, toys and everyday care from local sellers are coming to the Shop. Sellers can sign up now to get listed.',
      target: '[data-tour="shop"]',
      highlights: ['Pet owners: shop here when we open', 'Sellers: sign up to get listed'],
    },
    {
      icon: 'store',
      kicker: 'Market',
      title: 'Find mobile groomers nearby',
      body: 'Browse mobile groomers, then message or book on WhatsApp.',
      target: '[data-tour="market"]',
      highlights: ['Browsing and booking are free', 'Suggest a groomer you know'],
    },
    {
      icon: 'user',
      kicker: 'Shortcuts',
      title: 'Two handy shortcuts at the top',
      body: 'The wallet opens your Budget. The person icon opens Account for alerts, theme and this tour.',
      target: '.head-right',
    },
    {
      icon: 'sparkle',
      kicker: 'All set',
      tone: 'party',
      title: 'You’re all set!',
      body: 'Start with Friends: choose a username, share a photo or leave a comment.',
      highlights: ['Friends: post photos and comment', 'Account: replay this tour any time'],
      action: { label: 'Open Friends', tab: 'neighbourhood' },
    },
  ]
  return SHOP_ENABLED ? steps : steps.filter((step) => step.kicker !== 'Shop')
}

type WalkthroughProps = {
  mode: WalkthroughMode
  petName: string
  onDone: () => void
  /** Close the tour and open a screen, with one welcome toast. */
  onOpen: (tab: TourTab) => void
}

/**
 * A short guided tour shown after setup. Each step keeps the part of the screen
 * it talks about bright, while a bright card sits above it with Next and Back.
 */
export function Walkthrough({ mode, petName, onDone, onOpen }: WalkthroughProps) {
  const { notify } = useToast()
  const steps = stepsFor(mode, petName)
  const [index, setIndex] = useState(0)
  const [rect, setRect] = useState<{ top: number; left: number; width: number; height: number } | null>(
    null,
  )
  const cardRef = useRef<HTMLDivElement>(null)
  const step = steps[index] ?? steps[0]
  const action = step.action
  const last = index === steps.length - 1
  const progress = Math.round(((index + 1) / steps.length) * 100)

  const finish = (completed: boolean) => {
    notify(
      completed
        ? 'Tour complete — say hello in Friends when you are ready.'
        : 'Tour closed — you can replay it from Account.',
    )
    onDone()
  }

  // Keep the page still behind the card, and put focus on the new step.
  useEffect(() => {
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previous
    }
  }, [])

  useEffect(() => {
    cardRef.current?.focus()
  }, [index])

  useEffect(() => {
    const target = step.target ? document.querySelector<HTMLElement>(step.target) : null
    if (!target) {
      setRect(null)
      return
    }
    const update = () => {
      const box = target.getBoundingClientRect()
      setRect({
        top: box.top - 6,
        left: box.left - 6,
        width: box.width + 12,
        height: box.height + 12,
      })
    }
    update()
    const frame = window.requestAnimationFrame(update)
    window.addEventListener('resize', update)
    window.addEventListener('scroll', update, true)
    return () => {
      window.cancelAnimationFrame(frame)
      window.removeEventListener('resize', update)
      window.removeEventListener('scroll', update, true)
    }
  }, [step.target])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        finish(false)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  return (
    <>
      {rect ? (
        <div
          className="tour-ring"
          style={{ top: rect.top, left: rect.left, width: rect.width, height: rect.height }}
          aria-hidden="true"
        />
      ) : (
        <div className="tour-backdrop" aria-hidden="true" />
      )}
      <div className="tour-wrap">
        <div
          className="tour-card"
          role="dialog"
          aria-modal="true"
          aria-labelledby="tour-title"
          tabIndex={-1}
          ref={cardRef}
        >
          <div className="tour-top">
            <span className="tour-count">
              <Icon name="sparkle" size={11} />
              Step {index + 1} of {steps.length}
            </span>
            <button type="button" className="link-btn tour-skip" onClick={() => finish(false)}>
              Skip tour
            </button>
          </div>
          <div className="tour-progress" aria-hidden="true">
            <span style={{ width: progress + '%' }} />
          </div>
          <div className={'tour-hero' + (step.tone ? ' tone-' + step.tone : '')}>
            {step.tone === 'party' && (
              <span className="tour-confetti" aria-hidden="true">
                {Array.from({ length: 10 }, (_, bit) => (
                  <i key={bit} />
                ))}
              </span>
            )}
            <span className="tour-ic" aria-hidden="true">
              <Icon name={step.icon} size={27} />
            </span>
            <span className="tour-kicker">{step.kicker}</span>
          </div>
          <div className="tour-body" key={index}>
            <h2 id="tour-title">{step.title}</h2>
            <p>{step.body}</p>
            {step.highlights && (
              <ul className="tour-list">
                {step.highlights.map((line) => (
                  <li key={line}>
                    <Icon name="check" size={13} />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {action && (
            <Button type="button" className="tour-go" onClick={() => onOpen(action.tab)}>
              <Icon
                name={
                  action.tab === 'neighbourhood'
                    ? 'users'
                    : action.tab === 'claims'
                      ? 'shield'
                      : 'store'
                }
                size={16}
              />
              {action.label}
              <Icon name="arrowRight" size={15} />
            </Button>
          )}
          <div className="tour-actions">
            {index > 0 && (
              <Button
                variant="ghost"
                type="button"
                className="tour-back"
                onClick={() => setIndex((current) => Math.max(0, current - 1))}
              >
                Back
              </Button>
            )}
            {last && action ? (
              <Button
                variant="ghost"
                type="button"
                className="tour-next tour-done"
                onClick={() => finish(true)}
              >
                Done
              </Button>
            ) : (
              <Button
                type="button"
                className="tour-next"
                onClick={() => (last ? finish(true) : setIndex((current) => current + 1))}
              >
                {last ? 'Start using PetLyfe' : 'Next'}
              </Button>
            )}
          </div>
        </div>
      </div>
    </>
  )
}
