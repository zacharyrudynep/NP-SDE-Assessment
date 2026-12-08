import type { Session } from '@supabase/supabase-js'
import { describe, expect, it, vi } from 'vitest'
import { describeAuthError, ensureGuestSession } from './auth'

const session = (id: string) => ({ access_token: 't', user: { id } }) as unknown as Session

function fakeAuth(opts: { stored?: Session | null; getError?: Error; signInError?: Error } = {}) {
  return {
    getSession: vi.fn(async () => ({
      data: { session: opts.stored ?? null },
      error: opts.getError ?? null,
    })),
    signInAnonymously: vi.fn(async () =>
      opts.signInError
        ? { data: { user: null, session: null }, error: opts.signInError }
        : { data: { user: { id: 'new-guest' }, session: session('new-guest') }, error: null },
    ),
  } as unknown as Parameters<typeof ensureGuestSession>[0] & {
    getSession: ReturnType<typeof vi.fn>
    signInAnonymously: ReturnType<typeof vi.fn>
  }
}

describe('ensureGuestSession', () => {
  it('reuses a stored session without creating a new guest', async () => {
    const auth = fakeAuth({ stored: session('returning-guest') })
    const result = await ensureGuestSession(auth)
    expect(result.user.id).toBe('returning-guest')
    expect(auth.signInAnonymously).not.toHaveBeenCalled()
  })

  it('signs in anonymously on first launch', async () => {
    const auth = fakeAuth()
    const result = await ensureGuestSession(auth)
    expect(result.user.id).toBe('new-guest')
    expect(auth.signInAnonymously).toHaveBeenCalledOnce()
  })

  it('creates only one guest when called concurrently (StrictMode)', async () => {
    const auth = fakeAuth()
    const [a, b] = await Promise.all([ensureGuestSession(auth), ensureGuestSession(auth)])
    expect(a).toBe(b)
    expect(auth.signInAnonymously).toHaveBeenCalledOnce()
  })

  it('surfaces sign-in errors and allows a retry afterwards', async () => {
    const auth = fakeAuth({ signInError: new Error('Anonymous sign-ins are disabled') })
    await expect(ensureGuestSession(auth)).rejects.toThrow(/disabled/)
    await expect(ensureGuestSession(auth)).rejects.toThrow(/disabled/)
    expect(auth.signInAnonymously).toHaveBeenCalledTimes(2)
  })

  it('surfaces errors reading the stored session', async () => {
    await expect(ensureGuestSession(fakeAuth({ getError: new Error('storage broken') }))).rejects.toThrow('storage broken')
  })
})

describe('describeAuthError', () => {
  it('explains how to fix disabled anonymous sign-ins', () => {
    expect(describeAuthError(new Error('Anonymous sign-ins are disabled'))).toMatch(/Enable anonymous sign-ins/)
  })
  it('explains network failures', () => {
    expect(describeAuthError(new TypeError('Failed to fetch'))).toMatch(/connection/)
  })
})
