import type { Session, SupabaseClient } from '@supabase/supabase-js'

type AuthClient = Pick<SupabaseClient['auth'], 'getSession' | 'signInAnonymously'>

const inFlight = new WeakMap<AuthClient, Promise<Session>>()

/**
 * Returns the stored session if there is one, otherwise creates an anonymous
 * guest session. Concurrent callers share one request, so React StrictMode's
 * double effects cannot create two guest users.
 */
export function ensureGuestSession(auth: AuthClient): Promise<Session> {
  const pending = inFlight.get(auth)
  if (pending) return pending

  const promise = (async () => {
    const { data, error } = await auth.getSession()
    if (error) throw error
    if (data.session) return data.session

    const signIn = await auth.signInAnonymously()
    if (signIn.error) throw signIn.error
    if (!signIn.data.session) throw new Error('Anonymous sign-in returned no session.')
    return signIn.data.session
  })()

  inFlight.set(auth, promise)
  promise.then(
    () => inFlight.delete(auth),
    () => inFlight.delete(auth),
  )
  return promise
}

/** Turns Supabase/network errors into a short message a user can act on. */
export function describeAuthError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error)
  if (/anonymous sign-ins are disabled/i.test(message)) {
    return 'Guest sign-in is turned off for this project. Enable anonymous sign-ins in Supabase (Authentication > Sign In / Providers).'
  }
  if (/failed to fetch|network|load failed/i.test(message)) {
    return "We couldn't reach the server. Check your connection and try again."
  }
  if (/rate limit/i.test(message)) {
    return 'Too many guest sessions were created from this network. Wait a few minutes and try again.'
  }
  return message || 'Something went wrong while starting your session.'
}
