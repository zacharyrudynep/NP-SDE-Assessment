import { describe, expect, it } from 'vitest'
import { EnvError, isServiceRoleKey, readSupabaseEnv } from './env'

const jwt = (payload: object) =>
  ['eyJhbGciOiJIUzI1NiJ9', btoa(JSON.stringify(payload)).replace(/=+$/, ''), 'sig'].join('.')

describe('readSupabaseEnv', () => {
  it('returns trimmed values without a trailing slash', () => {
    expect(
      readSupabaseEnv({ VITE_SUPABASE_URL: ' https://abc.supabase.co/ ', VITE_SUPABASE_ANON_KEY: ' sb_publishable_x ' }),
    ).toEqual({ url: 'https://abc.supabase.co', anonKey: 'sb_publishable_x' })
  })

  it('names every missing variable', () => {
    expect(() => readSupabaseEnv({})).toThrow(/VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY/)
    expect(() => readSupabaseEnv({ VITE_SUPABASE_URL: 'https://a.supabase.co' })).toThrow(EnvError)
  })

  it('rejects invalid and non-https URLs', () => {
    expect(() => readSupabaseEnv({ VITE_SUPABASE_URL: 'nope', VITE_SUPABASE_ANON_KEY: 'k' })).toThrow(/valid URL/)
    expect(() => readSupabaseEnv({ VITE_SUPABASE_URL: 'http://a.supabase.co', VITE_SUPABASE_ANON_KEY: 'k' })).toThrow(/https/)
  })

  it('allows http for a local Supabase', () => {
    expect(readSupabaseEnv({ VITE_SUPABASE_URL: 'http://127.0.0.1:54321', VITE_SUPABASE_ANON_KEY: 'k' }).url).toBe(
      'http://127.0.0.1:54321',
    )
  })

  it('refuses a service-role key', () => {
    expect(() =>
      readSupabaseEnv({ VITE_SUPABASE_URL: 'https://a.supabase.co', VITE_SUPABASE_ANON_KEY: jwt({ role: 'service_role' }) }),
    ).toThrow(/service-role/)
  })
})

describe('isServiceRoleKey', () => {
  it('detects secret and service_role keys', () => {
    expect(isServiceRoleKey('sb_secret_abc')).toBe(true)
    expect(isServiceRoleKey(jwt({ role: 'service_role' }))).toBe(true)
  })

  it('accepts publishable and anon keys', () => {
    expect(isServiceRoleKey('sb_publishable_abc')).toBe(false)
    expect(isServiceRoleKey(jwt({ role: 'anon' }))).toBe(false)
    expect(isServiceRoleKey('not.a.jwt')).toBe(false)
  })
})
