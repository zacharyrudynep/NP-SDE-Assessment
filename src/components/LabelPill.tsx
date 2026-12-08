import type { Label } from '../types/task'
import { LABEL_BORDER, LABEL_DOT } from './labelColors'

export function LabelPill({ label, className = '' }: { label: Pick<Label, 'name' | 'color'>; className?: string }) {
  return (
    <span className={`inline-flex max-w-40 items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs text-fg-muted ${LABEL_BORDER[label.color]} ${className}`}>
      <span className={`size-1.5 shrink-0 rounded-full ${LABEL_DOT[label.color]}`} aria-hidden />
      <span className="truncate">{label.name}</span>
    </span>
  )
}

