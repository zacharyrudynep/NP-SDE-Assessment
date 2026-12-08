import { ArrowRight, Flag, PencilLine, Plus, Tag, Type, CalendarDays, CircleDot, UserMinus, UserPlus } from 'lucide-react'
import { PRIORITY_LABEL, STATUS_LABEL } from '../features/tasks/columns'
import { formatDueDate, formatRelative } from '../features/tasks/dates'
import { useActivity } from '../features/tasks/queries'
import type { TaskActivity, TaskPriority, TaskStatus } from '../types/task'

const status = (v: string | null) => (v ? (STATUS_LABEL[v as TaskStatus] ?? v) : '')
const priority = (v: string | null) => (v ? (PRIORITY_LABEL[v as TaskPriority] ?? v) : '')

function describe(a: TaskActivity): { icon: typeof Plus; text: React.ReactNode } {
  const b = (s: string) => <strong className="font-medium text-fg">{s}</strong>
  switch (a.event) {
    case 'created':
      return { icon: Plus, text: <>Created in {b(status(a.to_value))}</> }
    case 'status_changed':
      return { icon: ArrowRight, text: <>Moved from {b(status(a.from_value))} to {b(status(a.to_value))}</> }
    case 'priority_changed':
      return { icon: Flag, text: <>Priority {b(priority(a.from_value))} → {b(priority(a.to_value))}</> }
    case 'title_changed':
      return { icon: Type, text: <>Renamed from “{a.from_value}”</> }
    case 'due_changed':
      return {
        icon: CalendarDays,
        text: a.to_value ? <>Due date set to {b(formatDueDate(a.to_value))}</> : <>Due date removed</>,
      }
    case 'description_changed':
      return { icon: PencilLine, text: <>Description edited</> }
    case 'label_added':
      return { icon: Tag, text: <>Added label {b(a.to_value ?? '')}</> }
    case 'label_removed':
      return { icon: Tag, text: <>Removed label {b(a.to_value ?? '')}</> }
    case 'assignee_added':
      return { icon: UserPlus, text: <>Assigned {b(a.to_value ?? '')}</> }
    case 'assignee_removed':
      return { icon: UserMinus, text: <>Unassigned {b(a.to_value ?? '')}</> }
    default:
      return { icon: CircleDot, text: a.event }
  }
}

/** The task's history, newest first. Rows are written by database triggers, never by the client. */
export function ActivityList({ taskId }: { taskId: string }) {
  const { data, isPending, isError } = useActivity(taskId)

  return (
    <section aria-labelledby="activity-heading" className="border-t border-line pt-5">
      <h3 id="activity-heading" className="mb-3 font-quest text-[11px] font-bold tracking-[0.12em] text-fg-muted uppercase">
        Activity
      </h3>
      {isPending ? (
        <div className="space-y-2" aria-hidden>
          {[0, 1].map((i) => (
            <div key={i} className="h-4 w-2/3 animate-pulse rounded bg-surface-sunken" />
          ))}
        </div>
      ) : isError ? (
        <p className="text-sm text-fg-subtle">Activity couldn't be loaded right now.</p>
      ) : data.length === 0 ? (
        <p className="text-sm text-fg-subtle">No activity yet.</p>
      ) : (
        <ol className="relative space-y-3 before:absolute before:top-1 before:bottom-1 before:left-[11px] before:w-px before:bg-line">
          {data.map((a) => {
            const { icon: Icon, text } = describe(a)
            return (
              <li key={a.id} className="relative flex gap-3 text-sm">
                <span className="z-10 grid size-6 shrink-0 place-items-center rounded-full border border-line bg-surface text-accent">
                  <Icon className="size-3" aria-hidden />
                </span>
                <div className="min-w-0 pt-0.5">
                  <p className="break-words text-fg-muted">{text}</p>
                  <time dateTime={a.created_at} title={new Date(a.created_at).toLocaleString()} className="text-xs text-fg-subtle">
                    {formatRelative(a.created_at)}
                  </time>
                </div>
              </li>
            )
          })}
        </ol>
      )}
    </section>
  )
}
