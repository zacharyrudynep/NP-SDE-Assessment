import { ArrowDown, ArrowUp, Equal, Search, X } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { PRIORITY_LABEL } from '../features/tasks/columns'
import { DUE_FILTERS, DUE_FILTER_LABEL, isFiltering, type TaskFilters } from '../features/tasks/filters'
import { TASK_PRIORITIES, type Label, type TaskPriority, type TeamMember } from '../types/task'
import { Avatar } from './Avatar'
import { LABEL_DOT } from './labelColors'

const PRIORITY_ICON: Record<TaskPriority, typeof ArrowUp> = { high: ArrowUp, normal: Equal, low: ArrowDown }

function Chip({ pressed, onClick, children }: { pressed: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-3 py-1 font-quest text-[11px] font-bold whitespace-nowrap transition-colors ${
        pressed ? 'border-accent-line bg-accent-soft text-accent' : 'border-line text-fg-muted hover:border-line-strong hover:text-fg'
      }`}
    >
      {children}
    </button>
  )
}

/** Search plus priority and due-date filters, styled after the Main Quest filter bar. */
export function FilterBar({
  labels,
  members,
  filters,
  onChange,
  onReset,
  shown,
  total,
}: {
  labels: readonly Label[]
  members: readonly TeamMember[]
  filters: TaskFilters
  onChange: (patch: Partial<TaskFilters>) => void
  onReset: () => void
  shown: number
  total: number
}) {
  const input = useRef<HTMLInputElement>(null)
  const active = isFiltering(filters)

  // "/" jumps to search from anywhere on the board.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return
      if ((e.target as HTMLElement | null)?.closest('input, textarea, select, [contenteditable="true"], dialog[open]')) return
      e.preventDefault()
      input.current?.focus()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const togglePriority = (p: TaskPriority) =>
    onChange({ priorities: filters.priorities.includes(p) ? filters.priorities.filter((x) => x !== p) : [...filters.priorities, p] })

  return (
    <div className="mt-4 space-y-2.5 sm:mt-5">
      <div className="flex gap-2">
        <label className="relative flex min-w-0 flex-1 items-center">
          <span className="sr-only">Search tasks</span>
          <Search className="pointer-events-none absolute left-3 size-4 text-fg-subtle" aria-hidden />
          <input
            ref={input}
            type="search"
            value={filters.query}
            onChange={(e) => onChange({ query: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === 'Escape' && filters.query) {
                e.preventDefault()
                onChange({ query: '' })
              }
            }}
            placeholder="Search tasks"
            aria-keyshortcuts="/"
            className="w-full rounded-xl border border-line bg-surface/60 py-2.5 pr-10 pl-9 text-sm text-fg placeholder:text-fg-subtle focus:border-accent-line focus:ring-3 focus:ring-accent/15 focus:outline-none [&::-webkit-search-cancel-button]:hidden"
          />
          {filters.query ? (
            <button
              type="button"
              onClick={() => {
                onChange({ query: '' })
                input.current?.focus()
              }}
              aria-label="Clear search"
              className="absolute right-2 grid size-6 place-items-center rounded-md text-fg-subtle hover:bg-surface-hover hover:text-fg"
            >
              <X className="size-3.5" aria-hidden />
            </button>
          ) : (
            <kbd aria-hidden className="pointer-events-none absolute right-3 hidden rounded border border-line px-1.5 text-[11px] leading-5 text-fg-subtle sm:block">
              /
            </kbd>
          )}
        </label>
        {active && (
          <button
            type="button"
            onClick={() => onReset()}
            className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-red-500/35 bg-red-500/[0.06] px-3 text-sm text-red-700 transition-colors hover:bg-red-500/10 dark:text-red-300"
          >
            <X className="size-3.5" aria-hidden />
            Clear
          </button>
        )}
      </div>

      <div className="no-scrollbar -mx-4 flex items-center gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
        <span className="shrink-0 font-quest text-[10px] tracking-[0.2em] text-fg-subtle uppercase">Priority</span>
        <div role="group" aria-label="Filter by priority" className="flex gap-1.5">
          {[...TASK_PRIORITIES].reverse().map((p) => {
            const Icon = PRIORITY_ICON[p]
            return (
              <Chip key={p} pressed={filters.priorities.includes(p)} onClick={() => togglePriority(p)}>
                <Icon className="size-3" aria-hidden />
                {PRIORITY_LABEL[p]}
              </Chip>
            )
          })}
        </div>
        <span aria-hidden className="mx-1 h-4 w-px shrink-0 bg-line" />
        <span className="shrink-0 font-quest text-[10px] tracking-[0.2em] text-fg-subtle uppercase">Due</span>
        <div role="group" aria-label="Filter by due date" className="flex gap-1.5">
          {DUE_FILTERS.map((d) => (
            <Chip key={d} pressed={filters.due === d} onClick={() => onChange({ due: filters.due === d ? null : d })}>
              {DUE_FILTER_LABEL[d]}
            </Chip>
          ))}
        </div>
        {labels.length > 0 && (
          <>
            <div className="flex shrink-0 items-center gap-2">
            <span aria-hidden className="mx-1 h-4 w-px shrink-0 bg-line" />
            <span className="shrink-0 font-quest text-[10px] tracking-[0.2em] text-fg-subtle uppercase">Labels</span>
            <div role="group" aria-label="Filter by label" className="flex gap-1.5">
              {labels.map((l) => (
                <Chip
                  key={l.id}
                  pressed={filters.labels.includes(l.id)}
                  onClick={() =>
                    onChange({ labels: filters.labels.includes(l.id) ? filters.labels.filter((x) => x !== l.id) : [...filters.labels, l.id] })
                  }
                >
                  <span className={`size-1.5 rounded-full ${LABEL_DOT[l.color]}`} aria-hidden />
                  <span className="font-sans text-xs font-medium normal-case">{l.name}</span>
                </Chip>
              ))}
            </div>
            </div>
          </>
        )}
        {members.length > 0 && (
          <>
            <div className="flex shrink-0 items-center gap-2">
            <span aria-hidden className="mx-1 h-4 w-px shrink-0 bg-line" />
            <span className="shrink-0 font-quest text-[10px] tracking-[0.2em] text-fg-subtle uppercase">Assignee</span>
            <div role="group" aria-label="Filter by assignee" className="flex gap-1.5">
              {members.map((m) => (
                <Chip
                  key={m.id}
                  pressed={filters.assignees.includes(m.id)}
                  onClick={() =>
                    onChange({
                      assignees: filters.assignees.includes(m.id) ? filters.assignees.filter((x) => x !== m.id) : [...filters.assignees, m.id],
                    })
                  }
                >
                  <Avatar member={m} className="-ml-2 size-5! text-[9px]!" />
                  <span className="font-sans text-xs font-medium normal-case">{m.name}</span>
                </Chip>
              ))}
            </div>
            </div>
          </>
        )}
        <p role="status" className="ml-auto hidden shrink-0 font-quest text-[10px] tracking-[0.15em] text-fg-subtle uppercase sm:block">
          {active ? `Showing ${shown} of ${total}` : ''}
        </p>
      </div>
    </div>
  )
}

