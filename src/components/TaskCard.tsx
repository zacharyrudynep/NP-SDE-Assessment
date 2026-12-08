import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { ArrowDown, ArrowUp, CalendarDays, Equal } from 'lucide-react'
import { PRIORITY_LABEL } from '../features/tasks/columns'
import { dueState, formatDueDate, type DueState } from '../features/tasks/dates'
import type { Task, TaskPriority } from '../types/task'

const PRIORITY_STYLE: Record<TaskPriority, { icon: typeof ArrowUp; className: string }> = {
  high: { icon: ArrowUp, className: 'bg-red-50 text-red-700 ring-red-600/15 dark:bg-red-500/10 dark:text-red-300 dark:ring-red-400/20' },
  normal: { icon: Equal, className: 'bg-neutral-100 text-neutral-600 ring-neutral-500/10 dark:bg-neutral-800 dark:text-neutral-300 dark:ring-neutral-400/15' },
  low: { icon: ArrowDown, className: 'bg-sky-50 text-sky-700 ring-sky-600/15 dark:bg-sky-500/10 dark:text-sky-300 dark:ring-sky-400/20' },
}

const DUE_STYLE: Record<DueState, string> = {
  overdue: 'text-red-700 dark:text-red-300 font-medium',
  today: 'text-amber-700 dark:text-amber-300 font-medium',
  soon: 'text-amber-700 dark:text-amber-300',
  later: 'text-neutral-500 dark:text-neutral-400',
}

const CARD =
  'w-full rounded-lg border border-neutral-200 bg-white p-3 text-left shadow-xs dark:border-neutral-800 dark:bg-neutral-900'

export function PriorityBadge({ priority }: { priority: TaskPriority }) {
  const { icon: Icon, className } = PRIORITY_STYLE[priority]
  return (
    <span className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium ring-1 ring-inset ${className}`}>
      <Icon className="size-3" aria-hidden />
      {PRIORITY_LABEL[priority]}
      <span className="sr-only"> priority</span>
    </span>
  )
}

/** The visible content of a card, shared by the board and the drag overlay. */
function CardContent({ task }: { task: Task }) {
  const done = task.status === 'done'
  const due = task.due_date ? (done ? 'later' : dueState(task.due_date)) : null
  return (
    <>
      <p className={`text-sm font-medium leading-snug break-words ${done ? 'text-neutral-500 line-through decoration-neutral-300 dark:text-neutral-400 dark:decoration-neutral-600' : ''}`}>
        {task.title}
      </p>
      {task.description && (
        <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-neutral-500 dark:text-neutral-400">{task.description}</p>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <PriorityBadge priority={task.priority} />
        {task.due_date && due && (
          <span className={`inline-flex items-center gap-1 text-xs ${DUE_STYLE[due]}`}>
            <CalendarDays className="size-3.5" aria-hidden />
            <span className="sr-only">Due </span>
            {formatDueDate(task.due_date)}
            {due === 'overdue' && <span aria-hidden>· Overdue</span>}
            {due === 'overdue' && <span className="sr-only">, overdue</span>}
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
export function TaskCard({ task, onOpen }: { task: Task; onOpen: (task: Task) => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: task.id,
    data: { type: 'task', status: task.status },
  })

  return (
    <li ref={setNodeRef} style={{ transform: CSS.Translate.toString(transform), transition }} className="relative">
      <button
        type="button"
        {...attributes}
        {...listeners}
        aria-roledescription="draggable task"
        aria-describedby="dnd-instructions"
        onClick={() => onOpen(task)}
        className={`${CARD} cursor-grab touch-manipulation transition-[border-color,box-shadow] hover:border-neutral-300 hover:shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 active:cursor-grabbing dark:hover:border-neutral-700 ${
          isDragging ? 'opacity-0' : ''
        }`}
      >
        <CardContent task={task} />
      </button>
      {isDragging && (
        // Placeholder showing where the card will land.
        <div aria-hidden className="absolute inset-0 rounded-lg border-2 border-dashed border-indigo-300 bg-indigo-50/60 dark:border-indigo-500/40 dark:bg-indigo-500/5" />
      )}
    </li>
  )
}

/** The card that follows the pointer while dragging. */
export function TaskCardOverlay({ task }: { task: Task }) {
  return (
    <div className={`${CARD} rotate-[1.5deg] cursor-grabbing shadow-xl ring-1 shadow-neutral-900/10 ring-indigo-500/30`}>
      <CardContent task={task} />
    </div>
  )
}
