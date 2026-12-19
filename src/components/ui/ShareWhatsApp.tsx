import { wa } from '../../lib/format'
import { Icon } from '../../lib/icons'

type ShareWhatsAppProps = {
  /** Text that opens in WhatsApp, ready to send. */
  share: string
  /** Name for people who use a screen reader. */
  label: string
  /** Show the words beside the icon instead of the icon alone. */
  withText?: boolean
}

/** A small link that opens WhatsApp with a reminder ready to send. */
export function ShareWhatsApp({ share, label, withText = false }: ShareWhatsAppProps) {
  return (
    <a
      className={'btn ghost rem-share' + (withText ? ' with-text' : '')}
      href={wa(share)}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={label}
      title="Share on WhatsApp"
    >
      <Icon name="share" size={15} />
      {withText && 'Share on WhatsApp'}
    </a>
  )
}
