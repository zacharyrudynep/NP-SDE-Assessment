import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { readSupabaseEnv } from './env'

let client: SupabaseClient | null = null

/**
 * Lazily creates the single browser Supabase client. Throws EnvError when the
 * environment is misconfigured so the UI can show a setup message instead of
 * a blank page.
 */
export function getSupabase(): SupabaseClient {
  if (client) return client
  const { url, anonKey } = readSupabaseEnv(import.meta.env)
  client = createClient(url, anonKey, {
    auth: {
      persistSession: true, // keeps the same guest across refreshes and revisits
      autoRefreshToken: true,
      detectSessionInUrl: false,
    },
  })
  return client
}
