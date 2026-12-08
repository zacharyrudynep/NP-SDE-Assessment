import { getSupabase } from '../../lib/supabase'
import type { Label, LabelColor, Task, TaskActivity } from '../../types/task'
import type { TaskValues } from './validation'

// Each task row embeds its label links, so one request loads the whole board.
const COLUMNS = 'id,title,description,status,priority,due_date,position,user_id,created_at,updated_at,task_labels(label_id)'

type TaskRow = Omit<Task, 'label_ids'> & { task_labels?: { label_id: string }[] | null }

export function toTask({ task_labels, ...row }: TaskRow): Task {
  return { ...row, label_ids: (task_labels ?? []).map((l) => l.label_id) }
}

/** RLS limits this to the signed-in guest's own rows; no client-side user filter is needed. */
export async function fetchTasks(): Promise<Task[]> {
  const { data, error } = await getSupabase()
    .from('tasks')
    .select(COLUMNS)
    .order('position', { ascending: true })
    .order('created_at', { ascending: true })
  if (error) throw error
  return (data as TaskRow[]).map(toTask)
}

/** user_id is filled in by the database (default auth.uid()) and checked by RLS. */
export async function createTask(values: TaskValues & { position: number }): Promise<Task> {
  const { data, error } = await getSupabase().from('tasks').insert(values).select(COLUMNS).single()
  if (error) throw error
  return toTask(data as TaskRow)
}

export async function updateTask(id: string, patch: Partial<TaskValues> & { position?: number }): Promise<Task> {
  const { data, error } = await getSupabase().from('tasks').update(patch).eq('id', id).select(COLUMNS).single()
  if (error) throw error
  return toTask(data as TaskRow)
}

export async function deleteTask(id: string): Promise<void> {
  const { data, error } = await getSupabase().from('tasks').delete().eq('id', id).select('id')
  if (error) throw error
  if (!data || data.length === 0) {
    throw Object.assign(new Error('Task not found'), { code: 'PGRST116' })
  }
}

/** Re-inserts a just-deleted task with its original id, order and creation time (for Undo). */
export async function restoreTask(task: Task, existingLabelIds: ReadonlySet<string>): Promise<Task> {
  const { id, title, description, status, priority, due_date, position, created_at } = task
  const { error } = await getSupabase()
    .from('tasks')
    .insert({ id, title, description, status, priority, due_date, position, created_at })
  if (error) throw error
  // Re-attach the labels it had, skipping any label deleted in the meantime.
  await setTaskLabels(id, task.label_ids.filter((l) => existingLabelIds.has(l)), [])
  return fetchTask(id)
}

async function fetchTask(id: string): Promise<Task> {
  const { data, error } = await getSupabase().from('tasks').select(COLUMNS).eq('id', id).single()
  if (error) throw error
  return toTask(data as TaskRow)
}

/** Adds and removes label links for one task. RLS checks both the task and each label are yours. */
export async function setTaskLabels(taskId: string, add: readonly string[], remove: readonly string[]): Promise<void> {
  const db = getSupabase()
  if (add.length) {
    const { error } = await db.from('task_labels').insert(add.map((label_id) => ({ task_id: taskId, label_id })))
    if (error) throw error
  }
  if (remove.length) {
    const { error } = await db.from('task_labels').delete().eq('task_id', taskId).in('label_id', remove)
    if (error) throw error
  }
}

/** Saves task fields, then its label changes, and returns the fresh row. */
export async function saveTaskWithLabels(
  save: () => Promise<Task>,
  labelIds: readonly string[] | undefined,
): Promise<Task> {
  const task = await save()
  if (!labelIds) return task
  const add = labelIds.filter((l) => !task.label_ids.includes(l))
  const remove = task.label_ids.filter((l) => !labelIds.includes(l))
  if (!add.length && !remove.length) return task
  await setTaskLabels(task.id, add, remove)
  return fetchTask(task.id)
}

const LABEL_COLUMNS = 'id,name,color,created_at'

export async function fetchLabels(): Promise<Label[]> {
  const { data, error } = await getSupabase().from('labels').select(LABEL_COLUMNS).order('created_at', { ascending: true })
  if (error) throw error
  return data as Label[]
}

export async function createLabel(name: string, color: LabelColor): Promise<Label> {
  const { data, error } = await getSupabase().from('labels').insert({ name, color }).select(LABEL_COLUMNS).single()
  if (error) throw error
  return data as Label
}

export async function deleteLabel(id: string): Promise<void> {
  const { error } = await getSupabase().from('labels').delete().eq('id', id)
  if (error) throw error
}

export async function fetchActivity(taskId: string): Promise<TaskActivity[]> {
  const { data, error } = await getSupabase()
    .from('task_activity')
    .select('id,task_id,event,from_value,to_value,created_at')
    .eq('task_id', taskId)
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(50)
  if (error) throw error
  return data as TaskActivity[]
}
