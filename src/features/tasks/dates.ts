export type DueState = 'overdue' | 'today' | 'soon' | 'later'

/** Local calendar date as YYYY-MM-DD (not UTC, so "today" matches the user's clock). */
export function todayIso(now: Date = new Date()): string {
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function dayNumber(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number)
  return Date.UTC(y, m - 1, d) / 86_400_000
}

/** How urgent a due date is relative to today. "soon" means within the next 2 days. */
export function dueState(dueDate: string, today: string = todayIso()): DueState {
  const diff = dayNumber(dueDate) - dayNumber(today)
  if (diff < 0) return 'overdue'
  if (diff === 0) return 'today'
  if (diff <= 2) return 'soon'
  return 'later'
}

/** "Today", "Tomorrow", "Yesterday", or a short date like "Dec 9" (adds the year when it differs). */
export function formatDueDate(dueDate: string, today: string = todayIso()): string {
  const diff = dayNumber(dueDate) - dayNumber(today)
  if (diff === 0) return 'Today'
  if (diff === 1) return 'Tomorrow'
  if (diff === -1) return 'Yesterday'
  const [y, m, d] = dueDate.split('-').map(Number)
  const sameYear = y === Number(today.slice(0, 4))
  return new Date(y, m - 1, d).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    ...(sameYear ? {} : { year: 'numeric' }),
  })
}

/** "just now", "5 min ago", "3 h ago", "2 days ago", then a short date. */
export function formatRelative(iso: string, now: Date = new Date()): string {
  const then = new Date(iso)
  const seconds = Math.round((now.getTime() - then.getTime()) / 1000)
  if (seconds < 45) return 'just now'
  const minutes = Math.round(seconds / 60)
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours} h ago`
  const days = Math.round(hours / 24)
  if (days < 7) return `${days} ${days === 1 ? 'day' : 'days'} ago`
  return then.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    ...(then.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }),
  })
}
