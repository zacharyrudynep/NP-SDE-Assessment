import { Check, Plus, Settings2, Trash2 } from 'lucide-react'
import { useId, useState } from 'react'
import { describeDataError } from '../features/tasks/errors'
import { useLabelMutations } from '../features/tasks/queries'
import { LABEL_COLORS, type Label } from '../types/task'
import { LABEL_BORDER, LABEL_DOT } from './labelColors'

const LABEL_MAX = 30

/** The first colour no label uses yet, so new labels stay distinguishable. */
function nextColor(labels: readonly Label[]) {
  return LABEL_COLORS.find((c) => !labels.some((l) => l.color === c)) ?? LABEL_COLORS[labels.length % LABEL_COLORS.length]
}

/**
 * Choose labels for a task, create new ones inline, and (in edit mode) delete labels
 * you no longer need. Selection is part of the task form and is saved with it;
 * creating or deleting a label takes effect immediately.
 */
export function LabelPicker({
  userId,
  labels,
  usage,
  selected,
  onChange,
  disabled,
}: {
  userId: string
  labels: readonly Label[]
  usage: ReadonlyMap<string, number>
  selected: readonly string[]
  onChange: (ids: string[]) => void
  disabled: boolean
}) {
  const ids = useId()
  const { create, remove } = useLabelMutations(userId)
  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [managing, setManaging] = useState(false)
  const [confirming, setConfirming] = useState<Label | null>(null)

  const toggle = (id: string) => onChange(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id])

  const add = async () => {
    const trimmed = name.trim()
    if (!trimmed) return
    const existing = labels.find((l) => l.name.toLowerCase() === trimmed.toLowerCase())
    if (existing) {
      // Typing an existing name just selects it.
      if (!selected.includes(existing.id)) onChange([...selected, existing.id])
      setName('')
      return
    }
    setError(null)
    try {
      const label = await create.mutateAsync({ name: trimmed, color: nextColor(labels) })
      onChange([...selected, label.id])
      setName('')
    } catch (e) {
      setError(describeDataError(e))
    }
  }

  const confirmDelete = async () => {
    if (!confirming) return
    setError(null)
    try {
      await remove.mutateAsync(confirming.id)
      onChange(selected.filter((x) => x !== confirming.id))
      setConfirming(null)
    } catch (e) {
      setError(describeDataError(e))
    }
  }

  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between">
        <span id={`${ids}-label`} className="font-quest text-[11px] font-bold tracking-[0.12em] text-fg-muted uppercase">
          Labels <span className="font-sans font-normal tracking-normal normal-case text-fg-subtle">(optional)</span>
        </span>
        {labels.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setManaging((m) => !m)
              setConfirming(null)
            }}
            aria-pressed={managing}
            className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs text-fg-subtle hover:bg-surface-hover hover:text-fg"
          >
            <Settings2 className="size-3.5" aria-hidden />
            {managing ? 'Done' : 'Manage'}
          </button>
        )}
      </div>

      {labels.length > 0 && (
        <div role="group" aria-labelledby={`${ids}-label`} className="mb-2 flex flex-wrap gap-1.5">
          {labels.map((l) => {
            const on = selected.includes(l.id)
            return managing ? (
              <button
                key={l.id}
                type="button"
                onClick={() => setConfirming(l)}
                disabled={disabled || remove.isPending}
                aria-label={`Delete label ${l.name}`}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs text-fg-muted transition-colors hover:border-red-500/50 hover:text-red-600 dark:hover:text-red-300 ${LABEL_BORDER[l.color]}`}
              >
                <span className={`size-1.5 rounded-full ${LABEL_DOT[l.color]}`} aria-hidden />
                {l.name}
                <Trash2 className="size-3" aria-hidden />
              </button>
            ) : (
              <button
                key={l.id}
                type="button"
                aria-pressed={on}
                onClick={() => toggle(l.id)}
                disabled={disabled}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition-colors ${
                  on ? 'border-accent-line bg-accent-soft text-fg' : `text-fg-muted hover:text-fg ${LABEL_BORDER[l.color]}`
                }`}
              >
                {on ? <Check className="size-3 text-accent" aria-hidden /> : <span className={`size-1.5 rounded-full ${LABEL_DOT[l.color]}`} aria-hidden />}
                {l.name}
              </button>
            )
          })}
        </div>
      )}

      {confirming && (
        <div role="alert" className="mb-2 flex flex-wrap items-center gap-2 rounded-lg border border-red-500/30 bg-red-500/[0.06] px-3 py-2 text-sm">
          <span className="text-fg-muted">
            Delete “{confirming.name}”?{' '}
            {usage.get(confirming.id) ? `It will be removed from ${usage.get(confirming.id)} ${usage.get(confirming.id) === 1 ? 'task' : 'tasks'}.` : 'No tasks use it.'}
          </span>
          <div className="ml-auto flex gap-1.5">
            <button type="button" onClick={() => setConfirming(null)} className="rounded-md px-2 py-1 text-xs text-fg-muted hover:bg-surface-hover">
              Keep
            </button>
            <button type="button" onClick={confirmDelete} disabled={remove.isPending} className="rounded-md bg-red-600 px-2 py-1 text-xs font-medium text-white hover:bg-red-500 disabled:opacity-60">
              Delete label
            </button>
          </div>
        </div>
      )}

      {!managing && (
        <div className="flex gap-2">
          <input
            value={name}
            onChange={(e) => {
              setName(e.target.value)
              setError(null)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault() // don't submit the task form
                void add()
              }
            }}
            maxLength={LABEL_MAX}
            placeholder={labels.length ? 'Add or create a label' : 'Create your first label, e.g. Bug'}
            aria-label="New label name"
            disabled={disabled || create.isPending}
            className="min-w-0 flex-1 rounded-lg border border-line-strong bg-surface-sunken px-3 py-2 text-sm text-fg placeholder:text-fg-subtle focus:border-accent focus:ring-3 focus:ring-accent/20 focus:outline-none disabled:opacity-60"
          />
          <button
            type="button"
            onClick={() => void add()}
            disabled={disabled || create.isPending || !name.trim()}
            className="inline-flex items-center gap-1 rounded-lg border border-line-strong px-3 text-sm text-fg-muted hover:bg-surface-hover hover:text-fg disabled:opacity-50"
          >
            <Plus className="size-3.5" aria-hidden />
            Add
          </button>
        </div>
      )}
      {error && <p className="mt-1.5 text-sm text-red-600 dark:text-red-400">{error}</p>}
    </div>
  )
}
