import { Logo } from '../components/ui/Logo'
import { Icon, type IconName } from '../lib/icons'
import type { AccountKind } from '../types'

type StartChoiceProps = { onPick: (kind: AccountKind) => void }

const CHOICES: { kind: AccountKind; title: string; detail: string; icon: IconName }[] = [
  {
    kind: 'pet',
    title: 'I have a pet',
    detail: 'Set up your pet’s profile and today’s care tasks.',
    icon: 'paw',
  },
  {
    kind: 'business',
    title: 'I have a grooming business',
    detail: 'List your mobile grooming business in the Market.',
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
      <div className="auth-panel setup-panel">
        <span className="auth-logo">
          <Logo height={28} />
        </span>

        <div className="auth-head">
          <h1>Is this for a pet or a business?</h1>
          <p>Pick what you want to set up first.</p>
        </div>

        <div className="setup-choices" role="group" aria-label="Pet or business">
          {CHOICES.map((choice) => (
            <button
              key={choice.kind}
              type="button"
              className="setup-choice"
              onClick={() => onPick(choice.kind)}
            >
              <span className="setup-choice-icon" aria-hidden="true">
                <Icon name={choice.icon} size={19} />
              </span>
              <span className="setup-choice-body">
                <b>{choice.title}</b>
                <span>{choice.detail}</span>
              </span>
            </button>
          ))}
        </div>

        <p className="setup-choice-note">You can add a pet later from your profile.</p>
      </div>
    </div>
  )
}
