import { useCallback, useEffect, useState } from 'react'

/** Small tips shown on the home screen as the owner tries more features. */
export type TipId = 'tasks' | 'claims' | 'insurance' | 'sitter'

/** The follow-up guide shown on the screen a home tip opens. */
export const TIP_GUIDE: Record<TipId, { title: string; note: string }> = {
  tasks: {
    title: 'Add your first task here',
    note: 'Type a task, like Morning walk, then tap Add. On that day it shows on the Today card so you can tick it off.',
  },
  claims: {
    title: 'Start your claim here',
    note: 'Tap Start or Prepare insurance claim. Add photos of the invoice and tick off what your insurer asks for.',
  },
  insurance: {
    title: 'This is Insurance readiness',
    note: 'Each line is a record an insurer often checks. Add the missing ones to raise the score. PetLyfe does not sell insurance.',
  },
  sitter: {
    title: 'Make your sitter link here',
    note: 'Add a note and your phone, then tap Create link. Send the link to your sitter on WhatsApp.',
  },
}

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

function write(email: string | null, list: TipId[]) {
  if (!email) return
  try {
    localStorage.setItem(KEY + email, JSON.stringify(list))
  } catch {
    /* storage unavailable: the tip stays closed for this visit */
  }
}

/** Close one tip for this account on this phone, without a hook. */
export function dismissStoredTip(email: string | null, id: TipId) {
  const list = read(email)
  if (list.includes(id)) return
  write(email, [...list, id])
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
      write(email, next)
      setDismissed(next)
    },
    [dismissed, email],
  )

  return [dismissed, dismiss]
}
