import { getSupabase } from '../../lib/supabase'
import type { Task } from '../../types/task'
import type { TaskValues } from './validation'

const COLUMNS = 'id,title,description,status,priority,due_date,position,user_id,created_at,updated_at'

/** RLS limits this to the signed-in guest's own rows; no client-side user filter is needed. */
export async function fetchTasks(): Promise<Task[]> {
  const { data, error } = await getSupabase()
    .from('tasks')
    .select(COLUMNS)
    .order('position', { ascending: true })
    .order('created_at', { ascending: true })
  if (error) throw error
  return data as Task[]
}

/** user_id is filled in by the database (default auth.uid()) and checked by RLS. */
export async function createTask(values: TaskValues & { position: number }): Promise<Task> {
  const { data, error } = await getSupabase().from('tasks').insert(values).select(COLUMNS).single()
  if (error) throw error
  return data as Task
}

export async function updateTask(id: string, patch: Partial<TaskValues> & { position?: number }): Promise<Task> {
  const { data, error } = await getSupabase().from('tasks').update(patch).eq('id', id).select(COLUMNS).single()
  if (error) throw error
  return data as Task
}

export async function deleteTask(id: string): Promise<void> {
  const { data, error } = await getSupabase().from('tasks').delete().eq('id', id).select('id')
  if (error) throw error
  if (!data || data.length === 0) {
    throw Object.assign(new Error('Task not found'), { code: 'PGRST116' })
  }
}

/** Re-inserts a just-deleted task with its original id, order and creation time (for Undo). */
export async function restoreTask(task: Task): Promise<Task> {
  const { id, title, description, status, priority, due_date, position, created_at } = task
  const { data, error } = await getSupabase()
    .from('tasks')
    .insert({ id, title, description, status, priority, due_date, position, created_at })
    .select(COLUMNS)
    .single()
  if (error) throw error
  return data as Task
}
