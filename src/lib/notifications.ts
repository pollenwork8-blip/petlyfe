import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabase'

/** One row of the bell: Friends activity aimed at this account. */
export type AppNotification = {
  id: number
  kind: 'group_post' | 'comment' | 'like'
  actorName: string
  postId: string
  forumId: string
  title: string
  body: string
  createdAt: string
  readAt: string | null
}

type Row = {
  id?: unknown
  kind?: unknown
  actor_name?: unknown
  post_id?: unknown
  forum_id?: unknown
  title?: unknown
  body?: unknown
  created_at?: unknown
  read_at?: unknown
}

function parse(rows: unknown): AppNotification[] {
  if (!Array.isArray(rows)) return []
  return rows.flatMap((raw): AppNotification[] => {
    if (!raw || typeof raw !== 'object') return []
    const row = raw as Row
    const id = Number(row.id)
    const kind =
      row.kind === 'group_post' || row.kind === 'comment' || row.kind === 'like' ? row.kind : null
    const createdAt = typeof row.created_at === 'string' ? row.created_at : ''
    if (!Number.isFinite(id) || !kind || !createdAt) return []
    return [
      {
        id,
        kind,
        actorName: typeof row.actor_name === 'string' ? row.actor_name : '',
        postId: typeof row.post_id === 'string' ? row.post_id : '',
        forumId: typeof row.forum_id === 'string' ? row.forum_id : '',
        title: typeof row.title === 'string' && row.title ? row.title : 'Friends',
        body: typeof row.body === 'string' ? row.body : '',
        createdAt,
        readAt: typeof row.read_at === 'string' && row.read_at ? row.read_at : null,
      },
    ]
  })
}

/**
 * The signed-in account's notifications: newest first, with a live update when
 * a new row lands. The server writes the rows, so nothing here can invent one.
 * The list stays at 40 rows; older ones drop off the bell.
 */
export function useNotifications(userId: string | null) {
  const [items, setItems] = useState<AppNotification[]>([])

  const refresh = useCallback(async () => {
    if (!userId) {
      setItems([])
      return
    }
    try {
      const { data, error } = await supabase
        .from('notifications')
        .select('id,kind,actor_name,post_id,forum_id,title,body,created_at,read_at')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(40)
      if (!error) setItems(parse(data))
    } catch {
      /* offline: keep the list on screen */
    }
  }, [userId])

  useEffect(() => {
    if (!userId) {
      setItems([])
      return
    }
    void refresh()
  }, [userId, refresh])

  // A new notification lands while the app is open, and a return to the app
  // checks again in case a message arrived while it was in the background.
  useEffect(() => {
    if (!userId || typeof window === 'undefined') return
    const channel = supabase
      .channel('notifications-' + userId)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'notifications', filter: 'user_id=eq.' + userId },
        () => {
          void refresh()
        },
      )
      .subscribe()
    const onWake = () => {
      if (document.visibilityState === 'visible') void refresh()
    }
    window.addEventListener('focus', onWake)
    window.addEventListener('online', onWake)
    document.addEventListener('visibilitychange', onWake)
    return () => {
      void supabase.removeChannel(channel)
      window.removeEventListener('focus', onWake)
      window.removeEventListener('online', onWake)
      document.removeEventListener('visibilitychange', onWake)
    }
  }, [userId, refresh])

  const markRead = useCallback(async (id: number) => {
    const at = new Date().toISOString()
    setItems((current) =>
      current.map((item) => (item.id === id && !item.readAt ? { ...item, readAt: at } : item)),
    )
    try {
      await supabase.from('notifications').update({ read_at: at }).eq('id', id)
    } catch {
      /* the next refresh puts the real state back */
    }
  }, [])

  const markAllRead = useCallback(async () => {
    if (!userId) return
    const at = new Date().toISOString()
    setItems((current) => current.map((item) => (item.readAt ? item : { ...item, readAt: at })))
    try {
      await supabase.from('notifications').update({ read_at: at }).eq('user_id', userId).is('read_at', null)
    } catch {
      /* the next refresh puts the real state back */
    }
  }, [userId])

  const unread = items.filter((item) => !item.readAt).length
  return { items, unread, refresh, markRead, markAllRead }
}
