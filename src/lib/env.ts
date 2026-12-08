export interface SupabaseEnv {
  url: string
  anonKey: string
}

export class EnvError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'EnvError'
  }
}

/**
 * Validates the public Supabase settings. Fails loudly on missing values and
 * refuses anything that looks like a service-role key, which must never ship
 * to the browser.
 */
export function readSupabaseEnv(raw: Record<string, string | undefined>): SupabaseEnv {
  const url = raw.VITE_SUPABASE_URL?.trim()
  const anonKey = raw.VITE_SUPABASE_ANON_KEY?.trim()

  const missing = [
    !url && 'VITE_SUPABASE_URL',
    !anonKey && 'VITE_SUPABASE_ANON_KEY',
  ].filter(Boolean)
  if (missing.length > 0 || !url || !anonKey) {
    throw new EnvError(
      `Missing ${missing.join(' and ')}. Copy .env.example to .env and add your Supabase project URL and anon key.`,
    )
  }

  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    throw new EnvError('VITE_SUPABASE_URL is not a valid URL.')
  }
  if (parsed.protocol !== 'https:' && parsed.hostname !== 'localhost' && parsed.hostname !== '127.0.0.1') {
    throw new EnvError('VITE_SUPABASE_URL must use https.')
  }

  if (isServiceRoleKey(anonKey)) {
    throw new EnvError(
      'VITE_SUPABASE_ANON_KEY is a service-role / secret key. Use the public anon or publishable key instead.',
    )
  }

  return { url: url.replace(/\/+$/, ''), anonKey }
}

/** Detects new-style secret keys and legacy JWT keys whose role claim is service_role. */
export function isServiceRoleKey(key: string): boolean {
  if (key.startsWith('sb_secret_')) return true
  const parts = key.split('.')
  if (parts.length !== 3) return false
  try {
    const payload = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')))
    return payload?.role === 'service_role'
  } catch {
    return false
  }
}
