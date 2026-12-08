/** Brand mark: three columns of decreasing height, the board at a glance. */
export function Logo({ className = 'size-7' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <rect width="32" height="32" rx="8" className="fill-accent" />
      <rect x="7" y="8" width="4.5" height="16" rx="2.25" fill="#fff" />
      <rect x="13.75" y="8" width="4.5" height="11" rx="2.25" fill="#fff" fillOpacity=".85" />
      <rect x="20.5" y="8" width="4.5" height="7" rx="2.25" fill="#fff" fillOpacity=".7" />
    </svg>
  )
}
