import { useState } from 'react'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Icon, type IconName } from '../../lib/icons'
import { useDismissedTips, type TipId } from '../../lib/tips'
import { usePet } from '../../store/PetStore'
import type { Tab } from '../../types'

type Tip = {
  id: TipId
  icon: IconName
  title: string
  note: string
  action: string
  run: () => void
}

type HomeTipProps = {
  onOpenTab: (tab: Tab) => void
  /** Open Activity on its Weekly plan slide. */
  onOpenPlan: () => void
  /** Open the sitter link panel on this screen. */
  onOpenSitter: () => void
}

/**
 * One small tip on the home screen, for features the owner can add when they
 * want them: care tasks, claims, insurance and the sitter link. A tip goes
 * away when the feature is used or the owner closes it. Closing one tip hides
 * all tips until the screen opens again, so they never stack up.
 */
export function HomeTip({ onOpenTab, onOpenPlan, onOpenSitter }: HomeTipProps) {
  const { state, session } = usePet()
  const [dismissed, dismiss] = useDismissedTips(session)
  const [closed, setClosed] = useState(false)

  const tips: Tip[] = []
  if ((state.week ?? []).length === 0) {
    tips.push({
      id: 'tasks',
      icon: 'check',
      title: 'Plan care tasks if you want them',
      note: 'Add walks, meals or medicine to the weekly plan. Tap a task on the Today card to log it.',
      action: 'Open weekly plan',
      run: onOpenPlan,
    })
  }
  if (state.claims.length === 0) {
    tips.push({
      id: 'claims',
      icon: 'clip',
      title: 'Have pet insurance?',
      note: 'Keep claim papers together under Pet → Claims. Add photos of the invoice and tick off what your insurer asks for.',
      action: 'Open Claims',
      run: () => onOpenTab('claims'),
    })
  }
  if (!state.pet.insurer && !state.pet.policy) {
    tips.push({
      id: 'insurance',
      icon: 'shield',
      title: 'See what an insurer usually asks for',
      note: 'Open Safety → Insurance readiness to check your pet’s records. PetLyfe does not sell insurance.',
      action: 'Open Safety',
      run: () => onOpenTab('safety'),
    })
  }
  if (!state.pet.sitterLinkMade) {
    tips.push({
      id: 'sitter',
      icon: 'users',
      title: 'Going away? Share care with a sitter',
      note: 'Make a private sitter link so a sitter can see the plan and tick off care while you are out.',
      action: 'Make a sitter link',
      run: onOpenSitter,
    })
  }

  const tip = tips.find((item) => !dismissed.includes(item.id))
  if (!tip || closed) return null

  const close = () => {
    setClosed(true)
    dismiss(tip.id)
  }

  return (
    <Card className="tip-card">
      <div className="tip-head">
        <span className="tip-ic" aria-hidden="true">
          <Icon name={tip.icon} size={16} />
        </span>
        <div className="tip-copy">
          <div className="k">Tip</div>
          <div className="tip-title">{tip.title}</div>
          <p>{tip.note}</p>
        </div>
        <button type="button" className="tip-x" aria-label="Dismiss tip" onClick={close}>
          ×
        </button>
      </div>
      <div className="tip-actions">
        <Button type="button" onClick={tip.run}>
          {tip.action}
        </Button>
        <button type="button" className="link-btn" onClick={close}>
          Not now
        </button>
      </div>
    </Card>
  )
}
