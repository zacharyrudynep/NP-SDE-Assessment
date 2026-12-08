import type { TaskPriority, TaskStatus } from '../../types/task'

export interface ColumnDef {
  status: TaskStatus
  title: string
  /** Tailwind classes for the small status marker in the column header. */
  dot: string
  emptyHint: string
}

export const COLUMNS: readonly ColumnDef[] = [
  { status: 'todo', title: 'To Do', dot: 'bg-neutral-400', emptyHint: 'Capture work that needs doing.' },
  { status: 'in_progress', title: 'In Progress', dot: 'bg-sky-500', emptyHint: 'Nothing in flight right now.' },
  { status: 'in_review', title: 'In Review', dot: 'bg-violet-500', emptyHint: 'Tasks waiting for review land here.' },
  { status: 'done', title: 'Done', dot: 'bg-emerald-500', emptyHint: 'Finished tasks will show up here.' },
]

export const STATUS_LABEL: Record<TaskStatus, string> = Object.fromEntries(
  COLUMNS.map((c) => [c.status, c.title]),
) as Record<TaskStatus, string>

export const PRIORITY_LABEL: Record<TaskPriority, string> = {
  low: 'Low',
  normal: 'Normal',
  high: 'High',
}
