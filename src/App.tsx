import { LayoutGrid, Loader2 } from 'lucide-react'
import { useGuestSession } from './auth/useGuestSession'
import { Board } from './components/Board'

export default function App() {
  const { state, retry } = useGuestSession()

  return (
    <div className="flex min-h-dvh flex-col bg-neutral-50 text-neutral-900 dark:bg-neutral-950 dark:text-neutral-100">
      <header className="flex h-14 shrink-0 items-center gap-2.5 border-b border-neutral-200 bg-white/80 px-4 backdrop-blur sm:px-6 dark:border-neutral-800 dark:bg-neutral-900/80">
        <span className="grid size-7 place-items-center rounded-md bg-indigo-600 text-white">
          <LayoutGrid className="size-4" aria-hidden />
        </span>
        <span className="text-sm font-semibold tracking-tight">Taskboard</span>
        {state.status === 'ready' && (
          <span className="ml-auto rounded-full border border-neutral-200 px-2 py-0.5 text-xs text-neutral-500 dark:border-neutral-800 dark:text-neutral-400" title={`Guest ID ${state.session.user.id}`}>
            Guest session
          </span>
        )}
      </header>

      {state.status === 'ready' ? (
        <main className="flex min-h-0 flex-1 flex-col">
          <Board userId={state.session.user.id} />
        </main>
      ) : (
        <main className="flex flex-1 items-center justify-center p-6">
          {state.status === 'loading' ? (
            <p role="status" className="flex items-center gap-2 text-sm text-neutral-500 dark:text-neutral-400">
              <Loader2 className="size-4 animate-spin" aria-hidden />
              Starting your guest workspace…
            </p>
          ) : (
            <div role="alert" className="w-full max-w-sm rounded-xl border border-neutral-200 bg-white p-6 shadow-sm dark:border-neutral-800 dark:bg-neutral-900">
              <h1 className="text-base font-semibold">{state.kind === 'config' ? 'Setup needed' : "Couldn't start your session"}</h1>
              <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">{state.message}</p>
              {state.kind === 'auth' && (
                <button
                  type="button"
                  onClick={retry}
                  className="mt-4 rounded-md bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
                >
                  Try again
                </button>
              )}
            </div>
          )}
        </main>
      )}
    </div>
  )
}
