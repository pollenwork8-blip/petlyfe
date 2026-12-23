import { useCallback, useEffect, useState } from 'react'

/** Small tips shown on the home screen as the owner tries more features. */
export type TipId = 'tasks' | 'claims' | 'insurance' | 'sitter'

const KEY = 'petlyfe.tips.'

function read(email: string | null): TipId[] {
  if (!email) return []
  try {
    const raw = localStorage.getItem(KEY + email)
    const list: unknown = raw ? JSON.parse(raw) : []
    return Array.isArray(list) ? list.filter((item): item is TipId => typeof item === 'string') : []
  } catch {
    return []
  }
}

/** Tips the owner closed, saved for this account on this phone. */
export function useDismissedTips(email: string | null): [TipId[], (id: TipId) => void] {
  const [dismissed, setDismissed] = useState<TipId[]>(() => read(email))

  useEffect(() => {
    setDismissed(read(email))
  }, [email])

  const dismiss = useCallback(
    (id: TipId) => {
      if (dismissed.includes(id)) return
      const next = [...dismissed, id]
      if (email) {
        try {
          localStorage.setItem(KEY + email, JSON.stringify(next))
        } catch {
          /* storage unavailable: the tip stays closed for this visit */
        }
      }
      setDismissed(next)
    },
    [dismissed, email],
  )

  return [dismissed, dismiss]
}
