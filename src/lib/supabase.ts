import { createClient } from '@supabase/supabase-js'

/**
 * The project endpoint and its publishable key. Both are public: they ship in
 * this bundle by design, and row-level security decides what a visitor can
 * reach, so the key alone exposes nothing but the signed-in account's own row.
 */
const URL = 'https://zlcmtkxebwpalrybwrik.supabase.co'
const KEY = 'sb_publishable_M_vFzcsbmt8wEzb7uEQJ8A_-Is6kptO'

export const supabase = createClient(URL, KEY, {
  auth: { persistSession: true, autoRefreshToken: true },
})
