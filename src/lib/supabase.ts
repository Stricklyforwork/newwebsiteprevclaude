import { createClient } from '@supabase/supabase-js'
import type { Database } from './database.types'
import { DEMO_MODE, SUPABASE_KEY, SUPABASE_URL } from './env'

/**
 * Browser Supabase client. Null in demo mode.
 * PKCE flow keeps auth redirects in the query string (?code=...),
 * which works alongside the hash-based router.
 */
export const supabase = DEMO_MODE
  ? null
  : createClient<Database>(SUPABASE_URL, SUPABASE_KEY, {
      auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    })
