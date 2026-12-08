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

/** Smallest gap we allow between neighbours before renumbering a column. */
export const MIN_GAP = 1e-6

/**
 * Position for a card dropped between `before` and `after` (either may be
 * missing at the ends of a column). Returns null when the neighbours are too
 * close together and the column needs renumbering.
 */
export function positionBetween(before: number | undefined, after: number | undefined): number | null {
  if (before === undefined && after === undefined) return POSITION_STEP
  if (before === undefined) return (after as number) - POSITION_STEP
  if (after === undefined) return before + POSITION_STEP
  if (after - before < MIN_GAP * 2) return null
  return before + (after - before) / 2
}

export interface MovePlan {
  status: TaskStatus
  /** Every row whose position changes. Usually just the moved task. */
  updates: { id: string; position: number }[]
}

/**
 * Works out how to persist a drop. `orderedIds` is the destination column's
 * final order (including the moved task); `positions` gives current positions.
 */
export function planMove(
  taskId: string,
  status: TaskStatus,
  orderedIds: readonly string[],
  positions: ReadonlyMap<string, number>,
): MovePlan {
  const index = orderedIds.indexOf(taskId)
  if (index === -1) throw new Error('Moved task is not in the destination column')
  const before = index > 0 ? positions.get(orderedIds[index - 1]) : undefined
  const after = index < orderedIds.length - 1 ? positions.get(orderedIds[index + 1]) : undefined
  const position = positionBetween(before, after)
  if (position !== null) return { status, updates: [{ id: taskId, position }] }

  // Neighbours have run out of room: renumber the whole column evenly.
  const updates = orderedIds
    .map((id, i) => ({ id, position: (i + 1) * POSITION_STEP }))
    .filter((u) => u.id === taskId || positions.get(u.id) !== u.position)
  return { status, updates }
}
