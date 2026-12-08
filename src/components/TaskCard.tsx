import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { ArrowDown, ArrowUp, CalendarDays, Equal } from 'lucide-react'
import { PRIORITY_LABEL } from '../features/tasks/columns'
import { dueState, formatDueDate, type DueState } from '../features/tasks/dates'
import type { Label, Task, TaskPriority, TeamMember } from '../types/task'
import { AvatarStack } from './Avatar'
import { LabelPill } from './LabelPill'

/** Lookups the cards need to show names and colors for ids. */
export interface CardLookups {
  labels: ReadonlyMap<string, Label>
  members: ReadonlyMap<string, TeamMember>
}

const PRIORITY_STYLE: Record<TaskPriority, { icon: typeof ArrowUp; className: string }> = {
  high: { icon: ArrowUp, className: 'border-orange-500/40 bg-orange-500/10 text-orange-700 dark:text-orange-300' },
  normal: { icon: Equal, className: 'border-line-strong bg-transparent text-fg-muted' },
  low: { icon: ArrowDown, className: 'border-violet-500/35 bg-violet-500/10 text-violet-700 dark:text-violet-300' },
}

const DUE_STYLE: Record<DueState, string> = {
  overdue: 'text-red-700 dark:text-red-300 font-medium border-red-500/40! bg-red-500/10',
  today: 'text-amber-700 dark:text-amber-300 font-medium border-amber-500/40! bg-amber-500/10',
  soon: 'text-amber-700 dark:text-amber-300',
  later: 'text-fg-subtle',
}

const CARD = 'w-full rounded-xl border border-line bg-surface p-3.5 text-left shadow-card'

export function PriorityBadge({ priority }: { priority: TaskPriority }) {
  const { icon: Icon, className } = PRIORITY_STYLE[priority]
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-quest text-[10px] leading-4 font-bold ${className}`}>
      <Icon className="size-3" aria-hidden />
      {PRIORITY_LABEL[priority]}
      <span className="sr-only"> priority</span>
    </span>
  )
}

/** The visible content of a card, shared by the board and the drag overlay. */
function CardContent({ task, lookups }: { task: Task; lookups: CardLookups }) {
  const taskLabels = task.label_ids.map((id) => lookups.labels.get(id)).filter((l): l is Label => !!l)
  const assignees = task.assignee_ids.map((id) => lookups.members.get(id)).filter((m): m is TeamMember => !!m)
  const done = task.status === 'done'
  const due = task.due_date ? (done ? 'later' : dueState(task.due_date)) : null
  return (
    <>
      <p className={`text-[15px] font-semibold leading-snug break-words ${done ? 'text-fg-subtle line-through decoration-line-strong' : ''}`}>
        {task.title}
      </p>
      {task.description && (
        <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-fg-muted">{task.description}</p>
      )}
      {taskLabels.length > 0 && (
        <div className="mt-2.5 flex flex-wrap gap-1.5" aria-label="Labels">
          {taskLabels.slice(0, 3).map((l) => (
            <LabelPill key={l.id} label={l} />
          ))}
          {taskLabels.length > 3 && <span className="self-center text-xs text-fg-subtle">+{taskLabels.length - 3}</span>}
        </div>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <PriorityBadge priority={task.priority} />
        {task.due_date && due && (
          <span className={`inline-flex items-center gap-1 rounded-full border border-line px-2 py-0.5 text-xs ${DUE_STYLE[due]}`}>
            <CalendarDays className="size-3.5" aria-hidden />
            <span className="sr-only">Due </span>
            {formatDueDate(task.due_date)}
            {due === 'overdue' && <span aria-hidden>· Overdue</span>}
            {due === 'overdue' && <span className="sr-only">, overdue</span>}
          </span>
        )}
        {assignees.length > 0 && (
          <span className="ml-auto">
            <AvatarStack members={assignees} label="Assigned to" />
          </span>
        )}
      </div>
    </>
  )
}

/**
 * A card on the board. Click or Enter opens it; drag it with the mouse, a long
 * press on touch, or Space then the arrow keys.
 */
export function TaskCard({ task, lookups, onOpen }: { task: Task; lookups: CardLookups; onOpen: (task: Task) => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: task.id,
    data: { type: 'task', status: task.status },
  })

  return (
    <li ref={setNodeRef} style={{ transform: CSS.Translate.toString(transform), transition }} className="card-in relative">
      <button
        type="button"
        {...attributes}
        {...listeners}
        aria-roledescription="draggable task"
        aria-describedby="dnd-instructions"
        onClick={() => onOpen(task)}
        className={`${CARD} cursor-grab touch-manipulation transition-[border-color,box-shadow,transform] duration-150 hover:-translate-y-px hover:border-accent-line hover:shadow-raised active:cursor-grabbing ${
          isDragging ? 'opacity-0' : ''
        }`}
      >
        <CardContent task={task} lookups={lookups} />
      </button>
      {isDragging && (
        // Placeholder showing where the card will land.
        <div aria-hidden className="absolute inset-0 rounded-lg border-2 border-dashed border-accent-line bg-accent-soft" />
      )}
    </li>
  )
}

/** The card that follows the pointer while dragging. */
export function TaskCardOverlay({ task, lookups }: { task: Task; lookups: CardLookups }) {
  return (
    <div className={`${CARD} rotate-[1.5deg] cursor-grabbing border-accent-line shadow-overlay`}>
      <CardContent task={task} lookups={lookups} />
    </div>
  )
}
