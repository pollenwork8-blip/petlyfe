import { supabase } from './supabase'

/**
 * Email reminders. The app saves only the address and the on/off switch; a
 * daily job reads the saved records and sends the mail, so a reminder arrives
 * even when nobody opens the app that day.
 */
export type ReminderPrefs = { email: string; enabled: boolean }

export async function loadReminderPrefs(): Promise<ReminderPrefs | null> {
  try {
    const { data: session } = await supabase.auth.getSession()
    const id = session.session?.user.id
    if (!id) return null
    const { data, error } = await supabase
      .from('reminder_prefs')
      .select('email, enabled')
      .eq('user_id', id)
      .maybeSingle()
    if (error) return null
    if (!data) return { email: session.session?.user.email ?? '', enabled: false }
    return { email: String(data.email ?? ''), enabled: Boolean(data.enabled) }
  } catch {
    return null
  }
}

/** Save the switch and address. Returns false when there is no cloud session. */
export async function saveReminderPrefs(prefs: ReminderPrefs): Promise<boolean> {
  try {
    const { data: session } = await supabase.auth.getSession()
    const id = session.session?.user.id
    if (!id) return false
    const { error } = await supabase
      .from('reminder_prefs')
      .upsert({ user_id: id, email: prefs.email.trim(), enabled: prefs.enabled })
    return !error
  } catch {
    return false
  }
}
