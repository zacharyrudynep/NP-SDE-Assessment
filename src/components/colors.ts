import { LABEL_COLORS, type LabelColor } from '../types/task'

/** The first color nothing uses yet, so new labels and people stay easy to tell apart. */
export function nextColor(used: readonly { color: LabelColor }[]): LabelColor {
  return LABEL_COLORS.find((c) => !used.some((u) => u.color === c)) ?? LABEL_COLORS[used.length % LABEL_COLORS.length]
}

/** One or two initials for an avatar: "Maya Chen" -> "MC", "maya" -> "M". */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  const first = [...parts[0]][0] ?? ''
  const last = parts.length > 1 ? ([...parts[parts.length - 1]][0] ?? '') : ''
  return (first + last).toUpperCase()
}
