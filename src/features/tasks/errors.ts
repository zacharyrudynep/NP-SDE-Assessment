/** Turns Supabase / PostgREST / network errors into short, actionable messages. */
export function describeDataError(error: unknown): string {
  const e = (error ?? {}) as { message?: string; code?: string }
  const message = e.message ?? String(error)
  if (/failed to fetch|networkerror|load failed|network request failed/i.test(message)) {
    return "Couldn't reach the server. Check your connection and try again."
  }
  if (e.code === 'PGRST301' || /jwt expired/i.test(message)) {
    return 'Your session expired. Refresh the page to continue.'
  }
  if (e.code === '42501') return "You don't have permission to change that task."
  if (e.code === '23514') return 'Some of the task details are invalid. Check the fields and try again.'
  if (e.code === 'PGRST116') return 'That task no longer exists. It may have been deleted in another tab.'
  if (/task_assignees|team_members|task_comments/i.test(message)) {
    return 'Team members and comments need a database update. Run supabase/migrations/0003_team_comments.sql in the Supabase SQL editor.'
  }
  if (e.code === 'PGRST200' || /relationship between 'tasks' and 'task_labels'|task_labels|public\.labels|task_activity/i.test(message)) {
    return 'Labels need a database update. Run supabase/migrations/0002_labels_activity.sql in the Supabase SQL editor.'
  }
  if (e.code === '23505' && /team_members_user_name_key/i.test(message)) return 'That person is already on your team.'
  if (e.code === '23505' && /labels_user_name_key|duplicate key/i.test(message)) return 'You already have a label with that name.'
  if (e.code === '42P01' || /relation .* does not exist|could not find the table/i.test(message)) {
    return 'The tasks table is missing. Run supabase/migrations/0001_tasks.sql in the Supabase SQL editor.'
  }
  return message || 'Something went wrong. Please try again.'
}
