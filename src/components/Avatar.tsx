import type { LabelColor, TeamMember } from '../types/task'
import { initials } from './colors'

/** Filled backgrounds with dark initials: readable on both themes. */
const AVATAR_BG: Record<LabelColor, string> = {
  gold: 'bg-amber-300 text-amber-950',
  ember: 'bg-orange-400 text-orange-950',
  rose: 'bg-rose-300 text-rose-950',
  violet: 'bg-violet-300 text-violet-950',
  sky: 'bg-sky-300 text-sky-950',
  emerald: 'bg-emerald-300 text-emerald-950',
  stone: 'bg-stone-300 text-stone-900',
}


const SIZE = {
  sm: 'size-6 text-[10px]',
  md: 'size-7 text-[11px]',
} as const

export function Avatar({ member, size = 'sm', className = '' }: { member: Pick<TeamMember, 'name' | 'color'>; size?: keyof typeof SIZE; className?: string }) {
  return (
    <span
      title={member.name}
      aria-hidden
      className={`inline-grid shrink-0 place-items-center rounded-full font-semibold tracking-tight select-none ${SIZE[size]} ${AVATAR_BG[member.color]} ${className}`}
    >
      {initials(member.name)}
    </span>
  )
}

/** Overlapping avatars, "+N" past `max`. Screen readers get the names as text. */
export function AvatarStack({ members, max = 3, size = 'sm', label }: { members: readonly TeamMember[]; max?: number; size?: keyof typeof SIZE; label: string }) {
  if (members.length === 0) return null
  const shown = members.slice(0, max)
  const extra = members.length - shown.length
  return (
    <span className="inline-flex items-center">
      <span className="sr-only">
        {label}: {members.map((m) => m.name).join(', ')}
      </span>
      {shown.map((m, i) => (
        <Avatar key={m.id} member={m} size={size} className={`ring-2 ring-surface ${i > 0 ? '-ml-1.5' : ''}`} />
      ))}
      {extra > 0 && (
        <span aria-hidden className={`-ml-1.5 inline-grid place-items-center rounded-full bg-surface-sunken font-semibold text-fg-muted ring-2 ring-surface ${SIZE[size]}`}>
          +{extra}
        </span>
      )}
    </span>
  )
}
