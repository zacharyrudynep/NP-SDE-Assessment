import { TASK_PRIORITIES, TASK_STATUSES, type TaskPriority, type TaskStatus } from '../../types/task'

export const TITLE_MAX = 200
export const DESCRIPTION_MAX = 5000

/** What the create/edit form holds. Mirrors the database constraints. */
export interface TaskDraft {
  title: string
  description: string
  status: TaskStatus
  priority: TaskPriority
  due_date: string // '' or YYYY-MM-DD
}

export interface TaskValues {
  title: string
  description: string | null
  status: TaskStatus
  priority: TaskPriority
  due_date: string | null
}

export type DraftErrors = Partial<Record<keyof TaskDraft, string>>

export function emptyDraft(status: TaskStatus = 'todo'): TaskDraft {
  return { title: '', description: '', status, priority: 'normal', due_date: '' }
}

export function validateDraft(draft: TaskDraft): { ok: true; values: TaskValues } | { ok: false; errors: DraftErrors } {
  const errors: DraftErrors = {}
  const title = draft.title.trim()
  const description = draft.description.trim()

  if (!title) errors.title = 'Give the task a title.'
  else if (title.length > TITLE_MAX) errors.title = `Keep the title under ${TITLE_MAX} characters.`

  if (description.length > DESCRIPTION_MAX) errors.description = `Keep the description under ${DESCRIPTION_MAX} characters.`
  if (!TASK_STATUSES.includes(draft.status)) errors.status = 'Choose a column.'
  if (!TASK_PRIORITIES.includes(draft.priority)) errors.priority = 'Choose a priority.'
  if (draft.due_date && !isValidIsoDate(draft.due_date)) errors.due_date = 'Enter a valid date.'

  if (Object.keys(errors).length > 0) return { ok: false, errors }
  return {
    ok: true,
    values: {
      title,
      description: description || null,
      status: draft.status,
      priority: draft.priority,
      due_date: draft.due_date || null,
    },
  }
}

export function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [y, m, d] = value.split('-').map(Number)
  const date = new Date(Date.UTC(y, m - 1, d))
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d
}
