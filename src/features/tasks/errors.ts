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
  if (e.code === '42P01' || /relation .* does not exist|could not find the table/i.test(message)) {
    return 'The tasks table is missing. Run supabase/migrations/0001_tasks.sql in the Supabase SQL editor.'
  }
  return message || 'Something went wrong. Please try again.'
}
