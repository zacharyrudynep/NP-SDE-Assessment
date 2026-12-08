import type { Session } from '@supabase/supabase-js'
import { useCallback, useEffect, useState } from 'react'
import { describeAuthError, ensureGuestSession } from '../lib/auth'
import { EnvError } from '../lib/env'
import { getSupabase } from '../lib/supabase'

export type GuestSessionState =
  | { status: 'loading' }
  | { status: 'ready'; session: Session }
  | { status: 'error'; message: string; kind: 'config' | 'auth' }

/** Starts (or resumes) the anonymous guest session on first render. */
export function useGuestSession() {
  const [state, setState] = useState<GuestSessionState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    let unsubscribe: (() => void) | undefined

    const start = async () => {
      try {
        const supabase = getSupabase()
        const session = await ensureGuestSession(supabase.auth)
        if (cancelled) return
        setState({ status: 'ready', session })

        const { data } = supabase.auth.onAuthStateChange((event, next) => {
          if (cancelled) return
          if (next) setState({ status: 'ready', session: next })
          else if (event === 'SIGNED_OUT') setAttempt((n) => n + 1) // start a fresh guest
        })
        unsubscribe = () => data.subscription.unsubscribe()
      } catch (error) {
        if (cancelled) return
        setState(
          error instanceof EnvError
            ? { status: 'error', kind: 'config', message: error.message }
            : { status: 'error', kind: 'auth', message: describeAuthError(error) },
        )
      }
    }
    void start()

    return () => {
      cancelled = true
      unsubscribe?.()
    }
  }, [attempt])

  const retry = useCallback(() => {
    setState({ status: 'loading' })
    setAttempt((n) => n + 1)
  }, [])

  return { state, retry }
}
