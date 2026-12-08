import { Loader2, Trash2, UserPlus, Users, X } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { describeDataError } from '../features/tasks/errors'
import { useMemberMutations } from '../features/tasks/queries'
import type { TeamMember } from '../types/task'
import { Avatar, AvatarStack } from './Avatar'
import { nextColor } from './colors'

const NAME_MAX = 40

/** Header button showing the team, which opens the team manager. */
export function TeamButton({ members, onClick }: { members: readonly TeamMember[]; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-line-strong px-2.5 py-2 text-sm text-fg-muted transition-colors hover:border-accent-line hover:text-fg"
    >
      {members.length > 0 ? (
        <AvatarStack members={members} max={3} label="Team" />
      ) : (
        <Users className="size-4" aria-hidden />
      )}
      <span className="hidden font-quest text-xs font-bold tracking-wide sm:inline">Team</span>
      <span className="sr-only sm:hidden">Team</span>
    </button>
  )
}

/** Add and remove the people tasks can be assigned to. */
export function TeamPanel({
  open,
  userId,
  members,
  usage,
  onClose,
}: {
  open: boolean
  userId: string
  members: readonly TeamMember[]
  usage: ReadonlyMap<string, number>
  onClose: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const ids = useId()
  const { create, remove } = useMemberMutations(userId)
  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [confirming, setConfirming] = useState<TeamMember | null>(null)

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    else if (!open && dialog.open) dialog.close()
  }, [open])

  const close = () => {
    setConfirming(null)
    setError(null)
    onClose()
  }

  const add = async () => {
    const trimmed = name.trim()
    if (!trimmed) return
    if (members.some((m) => m.name.toLowerCase() === trimmed.toLowerCase())) {
      setError(`${trimmed} is already on your team.`)
      return
    }
    setError(null)
    try {
      await create.mutateAsync({ name: trimmed, color: nextColor(members) })
      setName('')
    } catch (e) {
      setError(describeDataError(e))
    }
  }

  const confirmRemove = async () => {
    if (!confirming) return
    setError(null)
    try {
      await remove.mutateAsync(confirming.id)
      setConfirming(null)
    } catch (e) {
      setError(describeDataError(e))
    }
  }

  return (
    <dialog
      ref={ref}
      aria-labelledby={`${ids}-title`}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
      className="mx-0 mt-auto mb-0 max-h-[85dvh] w-full max-w-none overflow-y-auto rounded-t-2xl border border-line bg-surface p-0 text-fg shadow-overlay backdrop:bg-black/50 backdrop:backdrop-blur-[2px] sm:m-auto sm:w-[calc(100%-2rem)] sm:max-w-md sm:rounded-2xl"
    >
      {open && (
        <div>
          <header className="relative flex items-center justify-between border-b border-line px-5 py-4 after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:bg-linear-to-r after:from-(--grad-from) after:to-(--grad-to)">
            <h2 id={`${ids}-title`} className="font-quest text-lg font-bold">
              Team
            </h2>
            <button type="button" onClick={close} aria-label="Close" className="rounded-md p-1 text-fg-subtle hover:bg-surface-hover hover:text-fg">
              <X className="size-4" aria-hidden />
            </button>
          </header>

          <div className="space-y-4 px-5 py-5">
            <p className="text-sm text-fg-muted">Add the people you work with, then assign them to tasks from the task panel.</p>

            <form
              onSubmit={(e) => {
                e.preventDefault()
                void add()
              }}
              className="flex gap-2"
            >
              <label htmlFor={`${ids}-name`} className="sr-only">
                Name
              </label>
              <input
                id={`${ids}-name`}
                autoFocus
                value={name}
                onChange={(e) => {
                  setName(e.target.value)
                  setError(null)
                }}
                maxLength={NAME_MAX}
                placeholder="Name, e.g. Maya Chen"
                disabled={create.isPending}
                className="min-w-0 flex-1 rounded-lg border border-line-strong bg-surface-sunken px-3 py-2 text-sm text-fg placeholder:text-fg-subtle focus:border-accent focus:ring-3 focus:ring-accent/20 focus:outline-none disabled:opacity-60"
              />
              <button type="submit" disabled={create.isPending || !name.trim()} className="btn-primary px-3.5 py-2 text-sm">
                {create.isPending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <UserPlus className="size-4" aria-hidden />}
                Add
              </button>
            </form>
            {error && (
              <p role="alert" className="text-sm text-red-600 dark:text-red-400">
                {error}
              </p>
            )}

            {members.length === 0 ? (
              <div className="rounded-xl border border-dashed border-line-strong px-4 py-6 text-center text-sm text-fg-subtle">
                No team members yet.
              </div>
            ) : (
              <ul className="divide-y divide-line rounded-xl border border-line">
                {members.map((m) => {
                  const count = usage.get(m.id) ?? 0
                  return (
                    <li key={m.id} className="px-3 py-2.5">
                      <div className="flex items-center gap-3">
                        <Avatar member={m} size="md" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">{m.name}</p>
                          <p className="text-xs text-fg-subtle">{count === 0 ? 'No tasks' : `${count} ${count === 1 ? 'task' : 'tasks'}`}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setConfirming(m)}
                          aria-label={`Remove ${m.name}`}
                          className="rounded-md p-1.5 text-fg-subtle hover:bg-red-500/10 hover:text-red-600 dark:hover:text-red-300"
                        >
                          <Trash2 className="size-4" aria-hidden />
                        </button>
                      </div>
                      {confirming?.id === m.id && (
                        <div role="alert" className="mt-2 flex flex-wrap items-center gap-2 rounded-lg border border-red-500/30 bg-red-500/[0.06] px-3 py-2 text-sm">
                          <span className="text-fg-muted">
                            Remove {m.name}? {count ? `They'll be unassigned from ${count} ${count === 1 ? 'task' : 'tasks'}.` : ''}
                          </span>
                          <div className="ml-auto flex gap-1.5">
                            <button type="button" onClick={() => setConfirming(null)} className="rounded-md px-2 py-1 text-xs text-fg-muted hover:bg-surface-hover">
                              Keep
                            </button>
                            <button
                              type="button"
                              onClick={confirmRemove}
                              disabled={remove.isPending}
                              className="rounded-md bg-red-600 px-2 py-1 text-xs font-medium text-white hover:bg-red-500 disabled:opacity-60"
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                      )}
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        </div>
      )}
    </dialog>
  )
}
