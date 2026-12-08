import { Clock, Loader2, Trash2, X } from 'lucide-react'
import { useEffect, useId, useRef, useState, type FormEvent, type MutableRefObject } from 'react'
import { COLUMNS, PRIORITY_LABEL } from '../features/tasks/columns'
import { formatRelative } from '../features/tasks/dates'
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
import { TASK_PRIORITIES, type Label, type Task, type TaskStatus, type TeamMember } from '../types/task'
import { ActivityList } from './ActivityList'
import { AssigneePicker } from './AssigneePicker'
import { CommentList } from './CommentList'
import { LabelPicker } from './LabelPicker'
import { useToast } from './toast'

export type DialogState = { mode: 'create'; status: TaskStatus } | { mode: 'edit'; task: Task } | null

const field =
  'w-full rounded-lg border border-line-strong bg-surface-sunken px-3 py-2.5 text-sm text-fg placeholder:text-fg-subtle focus:border-accent focus:outline-none focus:ring-3 focus:ring-accent/20 disabled:opacity-60 aria-invalid:border-red-500 aria-invalid:focus:ring-red-500/20'
const label = 'mb-1.5 block font-quest text-[11px] font-bold tracking-[0.12em] text-fg-muted uppercase'

function idsChanged(a: readonly string[], b: readonly string[]) {
  return a.length !== b.length || a.some((id) => !b.includes(id))
}

function toDraft(task: Task): TaskDraft {
  return {
    title: task.title,
    description: task.description ?? '',
    status: task.status,
    priority: task.priority,
    due_date: task.due_date ?? '',
  }
}

export function TaskDialog({
  state,
  userId,
  labels,
  usage,
  members,
  onClose,
}: {
  state: DialogState
  userId: string
  labels: readonly Label[]
  usage: ReadonlyMap<string, number>
  members: readonly TeamMember[]
  onClose: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const mutations = useTaskMutations(userId)
  const busy = mutations.create.isPending || mutations.update.isPending || mutations.remove.isPending
  // The form decides whether closing is safe (it knows about unsaved edits).
  const closeRequestRef = useRef<() => void>(() => onClose())
  // Editing opens as a side panel on larger screens; creating stays a centred dialog.
  const variant = state?.mode === 'edit' ? 'drawer' : 'modal'

  // Sync the native <dialog> (focus trap, Escape, backdrop) with React state.
  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (state && !dialog.open) dialog.showModal()
    else if (!state && dialog.open) dialog.close()
  }, [state])

  return (
    <dialog
      ref={ref}
      data-variant={variant}
      aria-labelledby="task-dialog-title"
      onCancel={(e) => {
        e.preventDefault() // Escape: close through React state, never mid-save
        closeRequestRef.current()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) closeRequestRef.current() // backdrop click
      }}
      className={`mx-0 mt-auto mb-0 max-h-[92dvh] w-full max-w-none overflow-y-auto rounded-t-2xl border border-line bg-surface p-0 text-fg shadow-overlay backdrop:bg-black/50 backdrop:backdrop-blur-[2px] ${
        variant === 'drawer'
          ? 'sm:my-0 sm:mr-0 sm:ml-auto sm:h-dvh sm:max-h-dvh sm:w-[30rem] sm:rounded-none sm:border-y-0 sm:border-r-0'
          : 'sm:m-auto sm:w-[calc(100%-2rem)] sm:max-w-lg sm:rounded-2xl'
      }`}
    >
      {state && (
        <TaskForm
          // A fresh form (and fresh state) every time the dialog opens.
          key={state.mode === 'edit' ? state.task.id : `new-${state.status}`}
          state={state}
          userId={userId}
          labels={labels}
          usage={usage}
          members={members}
          mutations={mutations}
          busy={busy}
          onClose={onClose}
          closeRequestRef={closeRequestRef}
        />
      )}
    </dialog>
  )
}

function TaskForm({
  state,
  userId,
  labels,
  usage,
  members,
  mutations,
  busy,
  onClose,
  closeRequestRef,
}: {
  state: NonNullable<DialogState>
  userId: string
  labels: readonly Label[]
  usage: ReadonlyMap<string, number>
  members: readonly TeamMember[]
  mutations: ReturnType<typeof useTaskMutations>
  busy: boolean
  onClose: () => void
  closeRequestRef: MutableRefObject<() => void>
}) {
  const ids = useId()
  const toast = useToast()
  const { create, update, remove, restore } = mutations
  const editing = state.mode === 'edit' ? state.task : null

  const [initial] = useState<TaskDraft>(() => (editing ? toDraft(editing) : emptyDraft(state.mode === 'create' ? state.status : 'todo')))
  const [draft, setDraft] = useState<TaskDraft>(initial)
  const [initialLabels] = useState<string[]>(() => editing?.label_ids ?? [])
  const [labelIds, setLabelIds] = useState<string[]>(initialLabels)
  const [initialAssignees] = useState<string[]>(() => editing?.assignee_ids ?? [])
  const [assigneeIds, setAssigneeIds] = useState<string[]>(initialAssignees)
  const [errors, setErrors] = useState<DraftErrors>({})
  const [saveError, setSaveError] = useState<string | null>(null)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [confirmingDiscard, setConfirmingDiscard] = useState(false)

  // Labels or people deleted while the form is open no longer count as a pending change.
  const liveLabelIds = labelIds.filter((id) => labels.some((l) => l.id === id))
  const liveAssigneeIds = assigneeIds.filter((id) => members.some((m) => m.id === id))
  const dirty =
    idsChanged(liveLabelIds, initialLabels.filter((id) => labels.some((l) => l.id === id))) ||
    idsChanged(liveAssigneeIds, initialAssignees.filter((id) => members.some((m) => m.id === id))) ||
    (Object.keys(draft) as (keyof TaskDraft)[]).some((k) => draft[k].trim() !== initial[k].trim())

  // Closing with unsaved edits asks first instead of silently throwing them away.
  const requestClose = () => {
    if (busy) return
    if (dirty) setConfirmingDiscard(true)
    else onClose()
  }
  useEffect(() => {
    closeRequestRef.current = requestClose
  })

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
        await update.mutateAsync({ id: editing.id, values: result.values, moveToEnd: result.values.status !== editing.status, links: { labelIds: liveLabelIds, assigneeIds: liveAssigneeIds } })
        toast({ kind: 'success', title: 'Task updated' })
      } else {
        await create.mutateAsync({ values: result.values, links: { labelIds: liveLabelIds, assigneeIds: liveAssigneeIds } })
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
      const deleted = editing
      await remove.mutateAsync(deleted.id)
      toast({
        kind: 'success',
        title: 'Task deleted',
        description: deleted.title,
        action: {
          label: 'Undo',
          onClick: () =>
            restore.mutate(deleted, {
              onSuccess: () => toast({ kind: 'success', title: 'Task restored' }),
              onError: (error) => toast({ kind: 'error', title: "Couldn't restore the task", description: describeDataError(error) }),
            }),
        },
      })
      onClose()
    } catch (error) {
      setConfirmingDelete(false)
      setSaveError(describeDataError(error))
    }
  }

  return (
    <form onSubmit={submit} noValidate className="flex min-h-full flex-col">
      <header className="relative flex items-center justify-between border-b border-line px-5 py-4 after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:bg-linear-to-r after:from-(--grad-from) after:to-(--grad-to)">
        <h2 id="task-dialog-title" className="font-quest text-lg font-bold">
          {editing ? 'Task details' : 'New task'}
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

      {editing && (
        <p className="flex items-center gap-1.5 border-b border-line bg-surface-sunken/60 px-5 py-2.5 text-xs text-fg-subtle">
          <Clock className="size-3.5" aria-hidden />
          <span>
            Created <time dateTime={editing.created_at} title={new Date(editing.created_at).toLocaleString()}>{formatRelative(editing.created_at)}</time>
            {editing.updated_at !== editing.created_at && (
              <>
                {' · '}Updated <time dateTime={editing.updated_at} title={new Date(editing.updated_at).toLocaleString()}>{formatRelative(editing.updated_at)}</time>
              </>
            )}
          </span>
        </p>
      )}

      <div className="flex-1 space-y-4 px-5 py-5">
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

        <LabelPicker userId={userId} labels={labels} usage={usage} selected={liveLabelIds} onChange={setLabelIds} disabled={busy} />

        <AssigneePicker userId={userId} members={members} selected={liveAssigneeIds} onChange={setAssigneeIds} disabled={busy} />

        {editing && <CommentList taskId={editing.id} />}
        {editing && <ActivityList taskId={editing.id} />}
      </div>

      {confirmingDiscard ? (
        <footer role="alertdialog" aria-label="Discard changes?" className="sticky bottom-0 z-20 flex flex-wrap items-center gap-2 border-t border-line bg-surface px-5 py-4">
          <span className="text-sm text-fg-muted">Discard your unsaved changes?</span>
          <div className="ml-auto flex items-center gap-2">
            <button type="button" autoFocus onClick={() => setConfirmingDiscard(false)} className="rounded-lg px-3 py-1.5 text-sm font-medium text-fg hover:bg-surface-hover">
              Keep editing
            </button>
            <button type="button" onClick={onClose} className="rounded-lg bg-red-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-red-500">
              Discard
            </button>
          </div>
        </footer>
      ) : (
      <footer className="sticky bottom-0 z-20 flex items-center gap-2 border-t border-line bg-surface px-5 py-4">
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
      )}
    </form>
  )
}
