import type { Task, TaskStatus } from '../../types/task'

export const POSITION_STEP = 1024

/** Position that places a new task at the bottom of a column. */
export function nextPosition(tasks: readonly Pick<Task, 'status' | 'position'>[], status: TaskStatus): number {
  let max: number | null = null
  for (const t of tasks) if (t.status === status && (max === null || t.position > max)) max = t.position
  return max === null ? POSITION_STEP : max + POSITION_STEP
}

/** Tasks for one column, in display order (position, then oldest first as a tiebreak). */
export function tasksInColumn<T extends Pick<Task, 'status' | 'position' | 'created_at'>>(tasks: readonly T[], status: TaskStatus): T[] {
  return tasks
    .filter((t) => t.status === status)
    .sort((a, b) => a.position - b.position || a.created_at.localeCompare(b.created_at))
}
