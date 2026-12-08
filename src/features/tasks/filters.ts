import { TASK_PRIORITIES, type Task, type TaskPriority } from '../../types/task'
import { dueState } from './dates'

export const DUE_FILTERS = ['overdue', 'week', 'none'] as const
export type DueFilter = (typeof DUE_FILTERS)[number]

export interface TaskFilters {
  query: string
  priorities: TaskPriority[] // empty = any priority
  due: DueFilter | null // null = any due date
  labels: string[] // label ids; empty = any. A task matches if it has ANY of them.
  assignees: string[] // team member ids; empty = anyone. A task matches if ANY of them is assigned.
}

export const NO_FILTERS: TaskFilters = { query: '', priorities: [], due: null, labels: [], assignees: [] }

export const DUE_FILTER_LABEL: Record<DueFilter, string> = {
  overdue: 'Overdue',
  week: 'Due in 7 days',
  none: 'No date',
}

export function isFiltering(f: TaskFilters): boolean {
  return f.query.trim() !== '' || f.priorities.length > 0 || f.due !== null || f.labels.length > 0 || f.assignees.length > 0
}

function dayDiff(a: string, b: string): number {
  const toDays = (iso: string) => {
    const [y, m, d] = iso.split('-').map(Number)
    return Date.UTC(y, m - 1, d) / 86_400_000
  }
  return toDays(a) - toDays(b)
}

/** Case- and accent-insensitive search over title and description; every word must match. */
export function matchesFilters(task: Task, f: TaskFilters, today: string): boolean {
  const words = normalize(f.query).split(/\s+/).filter(Boolean)
  if (words.length > 0) {
    const haystack = normalize(`${task.title} ${task.description ?? ''}`)
    if (!words.every((w) => haystack.includes(w))) return false
  }
  if (f.priorities.length > 0 && !f.priorities.includes(task.priority)) return false
  if (f.labels.length > 0 && !f.labels.some((l) => task.label_ids.includes(l))) return false
  if (f.assignees.length > 0 && !f.assignees.some((m) => task.assignee_ids.includes(m))) return false
  if (f.due) {
    if (f.due === 'none') return task.due_date === null
    if (!task.due_date || task.status === 'done') return false
    if (f.due === 'overdue') return dueState(task.due_date, today) === 'overdue'
    if (f.due === 'week') {
      const diff = dayDiff(task.due_date, today)
      return diff >= 0 && diff <= 7
    }
  }
  return true
}

function normalize(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
}

/** Filters live in the URL (?q=&priority=high,low&due=overdue) so a refresh or shared link keeps them. */
export function filtersFromSearch(search: string): TaskFilters {
  const params = new URLSearchParams(search)
  const priorities = (params.get('priority') ?? '')
    .split(',')
    .filter((p): p is TaskPriority => (TASK_PRIORITIES as readonly string[]).includes(p))
  const due = params.get('due')
  return {
    query: (params.get('q') ?? '').slice(0, 200),
    priorities: [...new Set(priorities)],
    due: (DUE_FILTERS as readonly string[]).includes(due ?? '') ? (due as DueFilter) : null,
    labels: uuidList(params.get('labels')),
    assignees: uuidList(params.get('assignees')),
  }
}

function uuidList(value: string | null): string[] {
  return [...new Set((value ?? '').split(',').filter((id) => /^[0-9a-f-]{36}$/i.test(id)))]
}

export function filtersToSearch(f: TaskFilters, existing = ''): string {
  const params = new URLSearchParams(existing)
  params.delete('q')
  params.delete('priority')
  params.delete('due')
  params.delete('labels')
  params.delete('assignees')
  if (f.query.trim()) params.set('q', f.query)
  if (f.priorities.length) params.set('priority', TASK_PRIORITIES.filter((p) => f.priorities.includes(p)).join(','))
  if (f.due) params.set('due', f.due)
  if (f.labels.length) params.set('labels', f.labels.join(','))
  if (f.assignees.length) params.set('assignees', f.assignees.join(','))
  const out = params.toString()
  return out ? `?${out}` : ''
}
