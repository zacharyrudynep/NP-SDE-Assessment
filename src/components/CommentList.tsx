import { Loader2, MessageSquare, Trash2 } from 'lucide-react'
import { useId, useState } from 'react'
import { formatRelative } from '../features/tasks/dates'
import { describeDataError } from '../features/tasks/errors'
import { useCommentMutations, useComments } from '../features/tasks/queries'

const BODY_MAX = 2000

/**
 * A task's comments, oldest first, with a box to add one. Comments save on their own
 * (they don't wait for the task form's Save button).
 */
export function CommentList({ taskId }: { taskId: string }) {
  const ids = useId()
  const { data, isPending, isError, refetch } = useComments(taskId)
  const { create, remove } = useCommentMutations(taskId)
  const [body, setBody] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [confirming, setConfirming] = useState<string | null>(null)

  const post = async () => {
    const trimmed = body.trim()
    if (!trimmed || create.isPending) return
    setError(null)
    try {
      await create.mutateAsync(trimmed)
      setBody('')
    } catch (e) {
      setError(describeDataError(e))
    }
  }

  const confirmDelete = async (id: string) => {
    setError(null)
    try {
      await remove.mutateAsync(id)
      setConfirming(null)
    } catch (e) {
      setError(describeDataError(e))
    }
  }

  return (
    <section aria-labelledby={`${ids}-h`} className="border-t border-line pt-5">
      <h3 id={`${ids}-h`} className="mb-3 flex items-center gap-2 font-quest text-[11px] font-bold tracking-[0.12em] text-fg-muted uppercase">
        Comments
        {data && data.length > 0 && <span className="rounded-full bg-accent-soft px-1.5 font-sans text-[10px] text-accent">{data.length}</span>}
      </h3>

      {isPending ? (
        <div className="space-y-2" aria-hidden>
          <div className="h-12 animate-pulse rounded-lg bg-surface-sunken" />
        </div>
      ) : isError ? (
        <p className="text-sm text-fg-subtle">
          Comments couldn't be loaded.{' '}
          <button type="button" onClick={() => void refetch()} className="font-medium text-accent hover:text-accent-hover">
            Try again
          </button>
        </p>
      ) : data.length === 0 ? (
        <p className="flex items-center gap-2 text-sm text-fg-subtle">
          <MessageSquare className="size-4" aria-hidden />
          No comments yet. Add notes, decisions or links for this task.
        </p>
      ) : (
        <ol className="space-y-2.5">
          {data.map((c) => (
            <li key={c.id} className="group rounded-lg border border-line bg-surface-sunken/60 px-3 py-2.5">
              <div className="mb-1 flex items-center gap-2 text-xs text-fg-subtle">
                <span className="font-medium text-fg-muted">You</span>
                <span aria-hidden>·</span>
                <time dateTime={c.created_at} title={new Date(c.created_at).toLocaleString()}>
                  {formatRelative(c.created_at)}
                </time>
                <button
                  type="button"
                  onClick={() => setConfirming(c.id)}
                  aria-label="Delete comment"
                  className="ml-auto rounded p-0.5 opacity-60 hover:bg-red-500/10 hover:text-red-600 hover:opacity-100 focus-visible:opacity-100 dark:hover:text-red-300"
                >
                  <Trash2 className="size-3.5" aria-hidden />
                </button>
              </div>
              <p className="text-sm break-words whitespace-pre-wrap text-fg">{c.body}</p>
              {confirming === c.id && (
                <div role="alert" className="mt-2 flex items-center gap-2 text-xs">
                  <span className="text-fg-muted">Delete this comment?</span>
                  <button type="button" onClick={() => setConfirming(null)} className="ml-auto rounded-md px-2 py-1 text-fg-muted hover:bg-surface-hover">
                    Keep
                  </button>
                  <button
                    type="button"
                    onClick={() => void confirmDelete(c.id)}
                    disabled={remove.isPending}
                    className="rounded-md bg-red-600 px-2 py-1 font-medium text-white hover:bg-red-500 disabled:opacity-60"
                  >
                    Delete
                  </button>
                </div>
              )}
            </li>
          ))}
        </ol>
      )}

      <div className="mt-3">
        <label htmlFor={`${ids}-new`} className="sr-only">
          Add a comment
        </label>
        <textarea
          id={`${ids}-new`}
          value={body}
          onChange={(e) => {
            setBody(e.target.value)
            setError(null)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
              e.preventDefault()
              void post()
            }
          }}
          maxLength={BODY_MAX}
          rows={2}
          placeholder="Write a comment…"
          disabled={create.isPending}
          className="w-full resize-y rounded-lg border border-line-strong bg-surface-sunken px-3 py-2 text-sm text-fg placeholder:text-fg-subtle focus:border-accent focus:ring-3 focus:ring-accent/20 focus:outline-none disabled:opacity-60"
        />
        <div className="mt-1.5 flex items-center gap-2">
          {error ? (
            <p role="alert" className="text-sm text-red-600 dark:text-red-400">
              {error}
            </p>
          ) : (
            <p className="hidden text-xs text-fg-subtle sm:block">Ctrl or ⌘ + Enter to post</p>
          )}
          <button
            type="button"
            onClick={() => void post()}
            disabled={!body.trim() || create.isPending}
            className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-accent-line px-3 py-1.5 text-sm font-medium text-accent hover:bg-accent-soft disabled:opacity-50"
          >
            {create.isPending && <Loader2 className="size-3.5 animate-spin" aria-hidden />}
            Comment
          </button>
        </div>
      </div>
    </section>
  )
}
