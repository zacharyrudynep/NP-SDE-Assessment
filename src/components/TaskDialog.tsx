import { Loader2, Trash2, X } from 'lucide-react'
import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { COLUMNS, PRIORITY_LABEL } from '../features/tasks/columns'
import { describeDataError } from '../features/tasks/errors'
import { useTaskMutations } from '../features/tasks/queries'
import {
  DESCRIPTION_MAX,
  emptyDraft,
  TITLE_MAX,
  validateDraft,
  type DraftErrors,
  type TaskDraft,
} from '../features/tasks/validation'
import { TASK_PRIORITIES, type Task, type TaskStatus } from '../types/task'
import { useToast } from './toast'

export type DialogState = { mode: 'create'; status: TaskStatus } | { mode: 'edit'; task: Task } | null

const field =
  'w-full rounded-lg border border-line-strong bg-surface-sunken px-3 py-2.5 text-sm text-fg placeholder:text-fg-subtle focus:border-accent focus:outline-none focus:ring-3 focus:ring-accent/20 disabled:opacity-60 aria-invalid:border-red-500 aria-invalid:focus:ring-red-500/20'
const label = 'mb-1.5 block font-quest text-[11px] font-bold tracking-[0.12em] text-fg-muted uppercase'

function toDraft(task: Task): TaskDraft {
  return {
    title: task.title,
    description: task.description ?? '',
    status: task.status,
    priority: task.priority,
    due_date: task.due_date ?? '',
  }
}

export function TaskDialog({ state, userId, onClose }: { state: DialogState; userId: string; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const mutations = useTaskMutations(userId)
  const busy = mutations.create.isPending || mutations.update.isPending || mutations.remove.isPending

  // Sync the native <dialog> (focus trap, Escape, backdrop) with React state.
  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (state && !dialog.open) dialog.showModal()
    else if (!state && dialog.open) dialog.close()
  }, [state])

  const requestClose = () => {
    if (!busy) onClose()
  }

  return (
    <dialog
      ref={ref}
      aria-labelledby="task-dialog-title"
      onCancel={(e) => {
        e.preventDefault() // Escape: close through React state, and never mid-save
        requestClose()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) requestClose() // backdrop click
      }}
      className="mx-0 mt-auto mb-0 max-h-[92dvh] w-full max-w-none overflow-y-auto rounded-t-2xl border border-line bg-surface p-0 text-fg shadow-overlay sm:m-auto sm:w-[calc(100%-2rem)] sm:max-w-lg sm:rounded-2xl backdrop:bg-black/40 backdrop:backdrop-blur-[2px]"
    >
      {state && (
        <TaskForm
          // A fresh form (and fresh state) every time the dialog opens.
          key={state.mode === 'edit' ? state.task.id : `new-${state.status}`}
          state={state}
          mutations={mutations}
          busy={busy}
          onClose={onClose}
          requestClose={requestClose}
        />
      )}
    </dialog>
  )
}

function TaskForm({
  state,
  mutations,
  busy,
  onClose,
  requestClose,
}: {
  state: NonNullable<DialogState>
  mutations: ReturnType<typeof useTaskMutations>
  busy: boolean
  onClose: () => void
  requestClose: () => void
}) {
  const ids = useId()
  const toast = useToast()
  const { create, update, remove } = mutations
  const editing = state.mode === 'edit' ? state.task : null

  const [draft, setDraft] = useState<TaskDraft>(() => (editing ? toDraft(editing) : emptyDraft(state.mode === 'create' ? state.status : 'todo')))
  const [errors, setErrors] = useState<DraftErrors>({})
  const [saveError, setSaveError] = useState<string | null>(null)
  const [confirmingDelete, setConfirmingDelete] = useState(false)

  const set = <K extends keyof TaskDraft>(key: K, value: TaskDraft[K]) => {
    setDraft((d) => ({ ...d, [key]: value }))
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }))
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const result = validateDraft(draft)
    if (!result.ok) {
      setErrors(result.errors)
      return
    }
    setSaveError(null)
    try {
      if (editing) {
        await update.mutateAsync({ id: editing.id, values: result.values, moveToEnd: result.values.status !== editing.status })
        toast({ kind: 'success', title: 'Task updated' })
      } else {
        await create.mutateAsync(result.values)
        toast({ kind: 'success', title: 'Task created' })
      }
      onClose()
    } catch (error) {
      setSaveError(describeDataError(error)) // keep the dialog open with the user's input
    }
  }

  const confirmDelete = async () => {
    if (!editing) return
    setSaveError(null)
    try {
      await remove.mutateAsync(editing.id)
      toast({ kind: 'success', title: 'Task deleted', description: editing.title })
      onClose()
    } catch (error) {
      setConfirmingDelete(false)
      setSaveError(describeDataError(error))
    }
  }

  return (
    <form onSubmit={submit} noValidate>
      <header className="relative flex items-center justify-between border-b border-line px-5 py-4 after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:bg-linear-to-r after:from-(--grad-from) after:to-(--grad-to)">
        <h2 id="task-dialog-title" className="font-quest text-lg font-bold">
          {editing ? 'Edit task' : 'New task'}
        </h2>
        <button
          type="button"
          onClick={requestClose}
          aria-label="Close"
          className="rounded-md p-1 text-fg-subtle hover:bg-surface-hover hover:text-fg"
        >
          <X className="size-4" aria-hidden />
        </button>
      </header>

      <div className="space-y-4 px-5 py-5">
        {saveError && (
          <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-200">
            {saveError}
          </div>
        )}

        <div>
          <label htmlFor={`${ids}-t`} className={label}>
            Title <span className="text-red-600" aria-hidden>*</span>
          </label>
          <input
            id={`${ids}-t`}
            autoFocus
            value={draft.title}
            onChange={(e) => set('title', e.target.value)}
            maxLength={TITLE_MAX}
            placeholder="What needs to be done?"
            required
            aria-invalid={!!errors.title}
            aria-describedby={errors.title ? `${ids}-t-err` : undefined}
            disabled={busy}
            className={field}
          />
          {errors.title && (
            <p id={`${ids}-t-err`} className="mt-1.5 text-sm text-red-600 dark:text-red-400">
              {errors.title}
            </p>
          )}
        </div>

        <div>
          <label htmlFor={`${ids}-d`} className={label}>
            Description <span className="font-sans font-normal tracking-normal normal-case text-fg-subtle">(optional)</span>
          </label>
          <textarea
            id={`${ids}-d`}
            value={draft.description}
            onChange={(e) => set('description', e.target.value)}
            maxLength={DESCRIPTION_MAX}
            rows={4}
            placeholder="Add details, links or acceptance criteria"
            aria-invalid={!!errors.description}
            disabled={busy}
            className={`${field} resize-y`}
          />
          {errors.description && <p className="mt-1.5 text-sm text-red-600 dark:text-red-400">{errors.description}</p>}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor={`${ids}-s`} className={label}>Status</label>
            <select id={`${ids}-s`} value={draft.status} onChange={(e) => set('status', e.target.value as TaskStatus)} disabled={busy} className={field}>
              {COLUMNS.map((c) => (
                <option key={c.status} value={c.status}>{c.title}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor={`${ids}-p`} className={label}>Priority</label>
            <select id={`${ids}-p`} value={draft.priority} onChange={(e) => set('priority', e.target.value as TaskDraft['priority'])} disabled={busy} className={field}>
              {TASK_PRIORITIES.map((p) => (
                <option key={p} value={p}>{PRIORITY_LABEL[p]}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor={`${ids}-due`} className={label}>Due date</label>
            <input
              id={`${ids}-due`}
              type="date"
              value={draft.due_date}
              onChange={(e) => set('due_date', e.target.value)}
              aria-invalid={!!errors.due_date}
              disabled={busy}
              className={field}
            />
            {errors.due_date && <p className="mt-1.5 text-sm text-red-600 dark:text-red-400">{errors.due_date}</p>}
          </div>
        </div>
      </div>

      <footer className="flex items-center gap-2 border-t border-line px-5 py-4">
        {editing &&
          (confirmingDelete ? (
            <div className="flex items-center gap-2">
              <span className="text-sm text-fg-muted">Delete this task?</span>
              <button
                type="button"
                onClick={confirmDelete}
                disabled={busy}
                className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-red-500 disabled:opacity-60"
              >
                {remove.isPending && <Loader2 className="size-3.5 animate-spin" aria-hidden />}
                Delete
              </button>
              <button type="button" onClick={() => setConfirmingDelete(false)} disabled={busy} className="rounded-lg px-2 py-1.5 text-sm text-fg-muted hover:bg-surface-hover">
                Keep
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmingDelete(true)}
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm text-fg-muted hover:bg-red-50 hover:text-red-700 dark:hover:bg-red-500/10 dark:hover:text-red-300"
            >
              <Trash2 className="size-4" aria-hidden />
              Delete
            </button>
          ))}
        <div className="ml-auto flex items-center gap-2">
          <button type="button" onClick={requestClose} disabled={busy} className="rounded-lg px-3 py-1.5 text-sm font-medium text-fg hover:bg-surface-hover disabled:opacity-60">
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy}
            className="btn-primary px-4 py-2 text-sm"
          >
            {(create.isPending || update.isPending) && <Loader2 className="size-3.5 animate-spin" aria-hidden />}
            {editing ? 'Save changes' : 'Create task'}
          </button>
        </div>
      </footer>
    </form>
  )
}
