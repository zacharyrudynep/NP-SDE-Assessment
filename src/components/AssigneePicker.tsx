import { Check, Plus } from 'lucide-react'
import { useState } from 'react'
import { describeDataError } from '../features/tasks/errors'
import { useMemberMutations } from '../features/tasks/queries'
import type { TeamMember } from '../types/task'
import { Avatar } from './Avatar'
import { nextColor } from './colors'

/**
 * Choose who a task is assigned to. Selection is saved with the task form; adding a
 * new person here also adds them to the team straight away.
 */
export function AssigneePicker({
  userId,
  members,
  selected,
  onChange,
  disabled,
}: {
  userId: string
  members: readonly TeamMember[]
  selected: readonly string[]
  onChange: (ids: string[]) => void
  disabled: boolean
}) {
  const { create } = useMemberMutations(userId)
  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)

  const toggle = (id: string) => onChange(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id])

  const add = async () => {
    const trimmed = name.trim()
    if (!trimmed) return
    const existing = members.find((m) => m.name.toLowerCase() === trimmed.toLowerCase())
    if (existing) {
      if (!selected.includes(existing.id)) onChange([...selected, existing.id])
      setName('')
      return
    }
    setError(null)
    try {
      const member = await create.mutateAsync({ name: trimmed, color: nextColor(members) })
      onChange([...selected, member.id])
      setName('')
    } catch (e) {
      setError(describeDataError(e))
    }
  }

  return (
    <div>
      <span id="assignees-label" className="mb-1.5 block font-quest text-[11px] font-bold tracking-[0.12em] text-fg-muted uppercase">
        Assignees <span className="font-sans font-normal tracking-normal normal-case text-fg-subtle">(optional)</span>
      </span>
      {members.length > 0 && (
        <div role="group" aria-labelledby="assignees-label" className="mb-2 flex flex-wrap gap-1.5">
          {members.map((m) => {
            const on = selected.includes(m.id)
            return (
              <button
                key={m.id}
                type="button"
                aria-pressed={on}
                onClick={() => toggle(m.id)}
                disabled={disabled}
                className={`inline-flex items-center gap-1.5 rounded-full border py-0.5 pr-2.5 pl-0.5 text-xs transition-colors ${
                  on ? 'border-accent-line bg-accent-soft text-fg' : 'border-line text-fg-muted hover:border-line-strong hover:text-fg'
                }`}
              >
                <Avatar member={m} className="size-5! text-[9px]!" />
                {m.name}
                {on && <Check className="size-3 text-accent" aria-hidden />}
              </button>
            )
          })}
        </div>
      )}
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
          maxLength={40}
          placeholder={members.length ? 'Add someone new' : 'Add your first team member, e.g. Maya'}
          aria-label="New team member name"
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
      {error && <p className="mt-1.5 text-sm text-red-600 dark:text-red-400">{error}</p>}
    </div>
  )
}
