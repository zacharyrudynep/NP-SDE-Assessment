import { useId } from 'react'

/** The Side Quest mark: a gold four-point star, the ornament used across the Main Quest family. */
export function LogoMark({ className = 'size-6' }: { className?: string }) {
  const id = useId()
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--grad-from)" />
          <stop offset="1" stopColor="var(--grad-to)" />
        </linearGradient>
      </defs>
      <path d="M16 2C17.1 11 21 14.9 30 16 21 17.1 17.1 21 16 30 14.9 21 11 17.1 2 16 11 14.9 14.9 11 16 2Z" fill={`url(#${id})`} />
    </svg>
  )
}

/** Wordmark in the Main Quest style: tracked eyebrow over a gold Cinzel name. */
export function Logo() {
  return (
    <div className="flex items-center gap-2.5">
      <LogoMark />
      <div className="leading-none">
        <span className="block font-quest text-[8px] tracking-[0.45em] text-fg-subtle uppercase">Your tasks</span>
        <span className="text-gold font-quest text-[19px] font-semibold tracking-[0.03em]">Side Quest</span>
      </div>
    </div>
  )
}
