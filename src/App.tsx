import { Loader2, UserRound } from 'lucide-react'
import { useGuestSession } from './auth/useGuestSession'
import { Board } from './components/Board'
import { Logo } from './components/Logo'
import { ThemeSwitcher } from './components/ThemeSwitcher'

export default function App() {
  const { state, retry } = useGuestSession()

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-canvas text-fg">
      <header className="flex h-14 shrink-0 items-center gap-3 border-b border-line bg-surface/80 px-4 backdrop-blur-md sm:px-6">
        <div className="flex items-center gap-2.5">
          <Logo />
          <span className="text-[15px] font-semibold tracking-tight">Taskboard</span>
        </div>
        <div className="ml-auto flex items-center gap-2">
          {state.status === 'ready' && (
            <span
              className="hidden items-center gap-1.5 rounded-full border border-line px-2.5 py-1 text-xs text-fg-muted sm:inline-flex"
              title={`Guest ID ${state.session.user.id}`}
            >
              <UserRound className="size-3.5" aria-hidden />
              Guest session
            </span>
          )}
          <ThemeSwitcher />
        </div>
      </header>

      {state.status === 'ready' ? (
        <main className="flex min-h-0 flex-1 flex-col">
          <Board userId={state.session.user.id} />
        </main>
      ) : (
        <main className="flex flex-1 items-center justify-center p-6">
          {state.status === 'loading' ? (
            <p role="status" className="flex items-center gap-2 text-sm text-fg-muted">
              <Loader2 className="size-4 animate-spin" aria-hidden />
              Starting your guest workspace…
            </p>
          ) : (
            <div role="alert" className="w-full max-w-sm rounded-xl border border-line bg-surface p-6 shadow-raised">
              <h1 className="text-base font-semibold">{state.kind === 'config' ? 'Setup needed' : "Couldn't start your session"}</h1>
              <p className="mt-1.5 text-sm leading-relaxed text-fg-muted">{state.message}</p>
              {state.kind === 'auth' && (
                <button
                  type="button"
                  onClick={retry}
                  className="mt-4 rounded-lg bg-accent px-3 py-1.5 text-sm font-medium text-accent-fg hover:bg-accent-hover"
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
