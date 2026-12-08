import { useGuestSession } from './auth/useGuestSession'

/**
 * Milestone 1 shell: proves the guest session works end to end.
 * The board itself arrives in Milestone 2.
 */
export default function App() {
  const { state, retry } = useGuestSession()

  return (
    <main className="flex min-h-dvh items-center justify-center bg-neutral-50 p-6 text-neutral-900 dark:bg-neutral-950 dark:text-neutral-100">
      <section
        aria-live="polite"
        className="w-full max-w-sm rounded-xl border border-neutral-200 bg-white p-6 shadow-sm dark:border-neutral-800 dark:bg-neutral-900"
      >
        {state.status === 'loading' && (
          <div className="flex items-center gap-3" role="status">
            <span className="size-4 animate-spin rounded-full border-2 border-indigo-500 border-t-transparent" aria-hidden />
            <p className="text-sm text-neutral-600 dark:text-neutral-400">Starting your guest workspace…</p>
          </div>
        )}

        {state.status === 'error' && (
          <div role="alert" className="space-y-4">
            <div>
              <h1 className="text-base font-semibold">
                {state.kind === 'config' ? 'Setup needed' : "Couldn't start your session"}
              </h1>
              <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">{state.message}</p>
            </div>
            {state.kind === 'auth' && (
              <button
                type="button"
                onClick={retry}
                className="rounded-md bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
              >
                Try again
              </button>
            )}
          </div>
        )}

        {state.status === 'ready' && (
          <div className="space-y-2">
            <h1 className="text-base font-semibold">Guest workspace ready</h1>
            <p className="text-sm text-neutral-600 dark:text-neutral-400">
              You're signed in as an anonymous guest. Your tasks will be private to this browser.
            </p>
            <p className="font-mono text-xs text-neutral-500" data-testid="guest-id">
              Guest ID: {state.session.user.id}
            </p>
          </div>
        )}
      </section>
    </main>
  )
}
