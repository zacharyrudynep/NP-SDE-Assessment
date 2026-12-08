export const TASK_STATUSES = ['todo', 'in_progress', 'in_review', 'done'] as const
export type TaskStatus = (typeof TASK_STATUSES)[number]

export const TASK_PRIORITIES = ['low', 'normal', 'high'] as const
export type TaskPriority = (typeof TASK_PRIORITIES)[number]

/** Mirrors public.tasks in supabase/migrations/0001_tasks.sql. */
export interface Task {
  id: string
  title: string
  description: string | null
  status: TaskStatus
  priority: TaskPriority
  due_date: string | null // ISO date, YYYY-MM-DD
  position: number
  user_id: string
  created_at: string
  updated_at: string
  /** Ids of the labels on this task (from public.task_labels). */
  label_ids: string[]
  /** Ids of the team members assigned to this task (from public.task_assignees). */
  assignee_ids: string[]
}

export const LABEL_COLORS = ['gold', 'ember', 'rose', 'violet', 'sky', 'emerald', 'stone'] as const
export type LabelColor = (typeof LABEL_COLORS)[number]

/** Mirrors public.labels in supabase/migrations/0002_labels_activity.sql. */
export interface Label {
  id: string
  name: string
  color: LabelColor
  created_at: string
}

export type ActivityEvent =
  | 'created'
  | 'status_changed'
  | 'priority_changed'
  | 'title_changed'
  | 'due_changed'
  | 'description_changed'
  | 'label_added'
  | 'label_removed'
  | 'assignee_added'
  | 'assignee_removed'

/** Mirrors public.task_activity (written by database triggers only). */
export interface TaskActivity {
  id: number
  task_id: string
  event: ActivityEvent
  from_value: string | null
  to_value: string | null
  created_at: string
}

/** Mirrors public.team_members in supabase/migrations/0003_team_comments.sql. */
export interface TeamMember {
  id: string
  name: string
  color: LabelColor
  created_at: string
}

/** Mirrors public.task_comments. */
export interface TaskComment {
  id: string
  task_id: string
  body: string
  created_at: string
}
