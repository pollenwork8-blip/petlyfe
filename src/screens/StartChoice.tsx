import { Logo } from '../components/ui/Logo'
import { Icon, type IconName } from '../lib/icons'
import type { AccountKind } from '../types'

type StartChoiceProps = { onPick: (kind: AccountKind) => void }

const CHOICES: {
  kind: AccountKind
  eyebrow: string
  title: string
  detail: string
  icon: IconName
}[] = [
  {
    kind: 'pet',
    eyebrow: 'For pet owners',
    title: 'I have a pet',
    detail: 'Set up your pet’s profile, then pick today’s care tasks.',
    icon: 'paw',
  },
  {
    kind: 'business',
    eyebrow: 'For groomers',
    title: 'I have a grooming business',
    detail: 'Add your business details and ask to be listed in the Market.',
    icon: 'store',
  },
]

/**
 * The first question on a new account: is it for a pet or a business?
 * A pet goes on to pet setup; a business skips pet setup and opens the Market.
 */
export function StartChoice({ onPick }: StartChoiceProps) {
  return (
    <div className="auth setup">
      <div className="auth-panel setup-panel start-panel">
        <span className="auth-logo">
          <Logo height={28} />
        </span>

        <div className="auth-head">
          <h1>Is this for a pet or a business?</h1>
          <p>Choose what you want to set up first.</p>
        </div>

        <div className="setup-choices" role="group" aria-label="Pet or business">
          {CHOICES.map((choice) => (
            <button
              key={choice.kind}
              type="button"
              className={'setup-choice choice-' + choice.kind}
              onClick={() => onPick(choice.kind)}
            >
              <span className="setup-choice-icon" aria-hidden="true">
                <Icon name={choice.icon} size={21} />
              </span>
              <span className="setup-choice-body">
                <span className="setup-choice-eyebrow">{choice.eyebrow}</span>
                <b>{choice.title}</b>
                <span className="setup-choice-detail">{choice.detail}</span>
              </span>
              <span className="setup-choice-go" aria-hidden="true">
                <Icon name="arrowRight" size={16} />
              </span>
            </button>
          ))}
        </div>

        <p className="setup-choice-note">You can add a pet later from your profile.</p>
      </div>
    </div>
  )
}
