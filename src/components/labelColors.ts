import type { LabelColor } from '../types/task'

/** Dot + border colors per label color. Text stays neutral so every color is readable in both themes. */
export const LABEL_DOT: Record<LabelColor, string> = {
  gold: 'bg-amber-400',
  ember: 'bg-orange-500',
  rose: 'bg-rose-400',
  violet: 'bg-violet-400',
  sky: 'bg-sky-400',
  emerald: 'bg-emerald-400',
  stone: 'bg-stone-400',
}

export const LABEL_BORDER: Record<LabelColor, string> = {
  gold: 'border-amber-400/35',
  ember: 'border-orange-500/35',
  rose: 'border-rose-400/35',
  violet: 'border-violet-400/35',
  sky: 'border-sky-400/35',
  emerald: 'border-emerald-400/35',
  stone: 'border-stone-400/35',
}

