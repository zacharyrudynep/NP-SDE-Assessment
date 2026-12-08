import { getSupabase } from '../../lib/supabase'
import type { Label, LabelColor, Task, TaskActivity, TaskComment, TeamMember } from '../../types/task'
import type { TaskValues } from './validation'

// Each task row embeds its label and assignee links, so one request loads the whole board.
const COLUMNS =
  'id,title,description,status,priority,due_date,position,user_id,created_at,updated_at,task_labels(label_id),task_assignees(member_id)'

type TaskRow = Omit<Task, 'label_ids' | 'assignee_ids'> & {
  task_labels?: { label_id: string }[] | null
  task_assignees?: { member_id: string }[] | null
}

export function toTask({ task_labels, task_assignees, ...row }: TaskRow): Task {
  return {
    ...row,
    label_ids: (task_labels ?? []).map((l) => l.label_id),
    assignee_ids: (task_assignees ?? []).map((a) => a.member_id),
  }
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
export async function restoreTask(
  task: Task,
  existingLabelIds: ReadonlySet<string>,
  existingMemberIds: ReadonlySet<string>,
): Promise<Task> {
  const { id, title, description, status, priority, due_date, position, created_at } = task
  const { error } = await getSupabase()
    .from('tasks')
    .insert({ id, title, description, status, priority, due_date, position, created_at })
  if (error) throw error
  // Re-attach the labels it had, skipping any label deleted in the meantime.
  await setTaskLabels(id, task.label_ids.filter((l) => existingLabelIds.has(l)), [])
  await setTaskAssignees(id, task.assignee_ids.filter((m) => existingMemberIds.has(m)), [])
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

/** Adds and removes assignees for one task. RLS checks both the task and each member are yours. */
export async function setTaskAssignees(taskId: string, add: readonly string[], remove: readonly string[]): Promise<void> {
  const db = getSupabase()
  if (add.length) {
    const { error } = await db.from('task_assignees').insert(add.map((member_id) => ({ task_id: taskId, member_id })))
    if (error) throw error
  }
  if (remove.length) {
    const { error } = await db.from('task_assignees').delete().eq('task_id', taskId).in('member_id', remove)
    if (error) throw error
  }
}

export interface TaskLinks {
  labelIds?: readonly string[]
  assigneeIds?: readonly string[]
}

/** What has to be added and removed to turn `current` into `wanted`. */
export function diffIds(current: readonly string[], wanted: readonly string[] | undefined) {
  if (!wanted) return { add: [], remove: [] }
  return { add: wanted.filter((id) => !current.includes(id)), remove: current.filter((id) => !wanted.includes(id)) }
}

/** Saves task fields, then its label and assignee changes, and returns the fresh row. */
export async function saveTaskWithLinks(save: () => Promise<Task>, links: TaskLinks = {}): Promise<Task> {
  const task = await save()
  const labels = diffIds(task.label_ids, links.labelIds)
  const assignees = diffIds(task.assignee_ids, links.assigneeIds)
  if (!labels.add.length && !labels.remove.length && !assignees.add.length && !assignees.remove.length) return task
  await setTaskLabels(task.id, labels.add, labels.remove)
  await setTaskAssignees(task.id, assignees.add, assignees.remove)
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

const MEMBER_COLUMNS = 'id,name,color,created_at'

export async function fetchMembers(): Promise<TeamMember[]> {
  const { data, error } = await getSupabase().from('team_members').select(MEMBER_COLUMNS).order('created_at', { ascending: true })
  if (error) throw error
  return data as TeamMember[]
}

export async function createMember(name: string, color: LabelColor): Promise<TeamMember> {
  const { data, error } = await getSupabase().from('team_members').insert({ name, color }).select(MEMBER_COLUMNS).single()
  if (error) throw error
  return data as TeamMember
}

export async function deleteMember(id: string): Promise<void> {
  const { error } = await getSupabase().from('team_members').delete().eq('id', id)
  if (error) throw error
}

const COMMENT_COLUMNS = 'id,task_id,body,created_at'

/** Oldest first, so the thread reads top to bottom. */
export async function fetchComments(taskId: string): Promise<TaskComment[]> {
  const { data, error } = await getSupabase()
    .from('task_comments')
    .select(COMMENT_COLUMNS)
    .eq('task_id', taskId)
    .order('created_at', { ascending: true })
    .limit(200)
  if (error) throw error
  return data as TaskComment[]
}

export async function createComment(taskId: string, body: string): Promise<TaskComment> {
  const { data, error } = await getSupabase().from('task_comments').insert({ task_id: taskId, body }).select(COMMENT_COLUMNS).single()
  if (error) throw error
  return data as TaskComment
}

export async function deleteComment(id: string): Promise<void> {
  const { error } = await getSupabase().from('task_comments').delete().eq('id', id)
  if (error) throw error
}
