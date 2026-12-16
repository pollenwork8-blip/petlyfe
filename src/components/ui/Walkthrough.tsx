import { useEffect, useRef, useState } from 'react'
import { Icon, type IconName } from '../../lib/icons'
import { Button } from './Button'
import { useToast } from './Toast'

export type WalkthroughMode = 'pet' | 'business'

type Step = {
  icon: IconName
  title: string
  body: string
  /** A part of the screen to keep bright while this step is shown. */
  target?: string
}

function stepsFor(mode: WalkthroughMode, petName: string): Step[] {
  if (mode === 'business') {
    return [
      {
        icon: 'check',
        title: 'Your business account is ready',
        body: 'Your home is the Market. Start there to get your grooming business listed.',
      },
      {
        icon: 'store',
        title: 'List your business in the Market',
        body: 'Pay for a listing month, then add your services, areas and photos. PetLyfe reviews your card before it goes live.',
        target: '[data-tour="market"]',
      },
      {
        icon: 'user',
        title: 'Shortcuts at the top',
        body: 'The wallet opens your budget. The person icon opens your account and settings.',
        target: '.head-right',
      },
      {
        icon: 'sparkle',
        title: 'You’re all set',
        body: 'You can open this walkthrough again any time in Account.',
      },
    ]
  }
  return [
    {
      icon: 'check',
      title: petName + ' is ready',
      body: 'Your pet’s profile and today’s care plan are done. You can change them any time.',
    },
    {
      icon: 'track',
      title: 'Today’s care lives on Activity',
      body: 'Tap a task in Today’s log to mark it done. Ticks stay filled until midnight.',
      target: '.activity-head',
    },
    {
      icon: 'paw',
      title: 'Everything is in the bottom bar',
      body: 'Pet holds the profile, vaccines, records, files and claims. Shop has the tracker, Market finds groomers, and Friends connects you with your estate.',
      target: 'nav',
    },
    {
      icon: 'user',
      title: 'Shortcuts at the top',
      body: 'The wallet opens your budget. The person icon opens your account, reminders and settings.',
      target: '.head-right',
    },
    {
      icon: 'sparkle',
      title: 'You’re all set',
      body: 'You can open this walkthrough again any time in Account.',
    },
  ]
}

type WalkthroughProps = {
  mode: WalkthroughMode
  petName: string
  onDone: () => void
}

/**
 * A short guided tour shown after setup. Each step keeps the part of the screen
 * it talks about bright, while the card sits above it with Next and Back.
 */
export function Walkthrough({ mode, petName, onDone }: WalkthroughProps) {
  const { notify } = useToast()
  const steps = stepsFor(mode, petName)
  const [index, setIndex] = useState(0)
  const [rect, setRect] = useState<{ top: number; left: number; width: number; height: number } | null>(
    null,
  )
  const cardRef = useRef<HTMLDivElement>(null)
  const step = steps[index] ?? steps[0]
  const last = index === steps.length - 1

  const finish = (completed: boolean) => {
    notify(
      completed
        ? 'Walkthrough done — you can replay it from Account.'
        : 'Walkthrough closed — you can replay it from Account.',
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
              Step {index + 1} of {steps.length}
            </span>
            <button type="button" className="link-btn tour-skip" onClick={() => finish(false)}>
              Skip
            </button>
          </div>
          <div className="tour-ic" aria-hidden="true">
            <Icon name={step.icon} size={22} />
          </div>
          <h2 id="tour-title">{step.title}</h2>
          <p>{step.body}</p>
          <div className="tour-dots" aria-hidden="true">
            {steps.map((_, dot) => (
              <i key={dot} className={dot === index ? 'on' : undefined} />
            ))}
          </div>
          <div className="tour-actions">
            {index > 0 && (
              <Button
                variant="ghost"
                type="button"
                onClick={() => setIndex((current) => Math.max(0, current - 1))}
              >
                Back
              </Button>
            )}
            <Button
              type="button"
              className="tour-next"
              onClick={() => (last ? finish(true) : setIndex((current) => current + 1))}
            >
              {last ? 'Start using PetLyfe' : 'Next'}
            </Button>
          </div>
        </div>
      </div>
    </>
  )
}
