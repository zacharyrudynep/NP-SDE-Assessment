import { Monitor, Moon, Sun } from 'lucide-react'
import type { ThemePreference } from '../theme/theme'
import { useTheme } from '../theme/useTheme'

const OPTIONS: { value: ThemePreference; label: string; icon: typeof Sun }[] = [
  { value: 'light', label: 'Light theme', icon: Sun },
  { value: 'dark', label: 'Dark theme', icon: Moon },
  { value: 'system', label: 'Match system theme', icon: Monitor },
]

export function ThemeSwitcher() {
  const { preference, setPreference } = useTheme()
  return (
    <div role="group" aria-label="Theme" className="flex items-center rounded-lg border border-line bg-surface-sunken p-0.5">
      {OPTIONS.map(({ value, label, icon: Icon }) => {
        const active = preference === value
        return (
          <button
            key={value}
            type="button"
            aria-pressed={active}
            aria-label={label}
            title={label}
            onClick={() => setPreference(value)}
            className={`grid size-7 place-items-center rounded-md transition-colors ${
              active ? 'bg-surface text-fg shadow-card ring-1 ring-line' : 'text-fg-subtle hover:text-fg'
            }`}
          >
            <Icon className="size-3.5" aria-hidden />
          </button>
        )
      })}
    </div>
  )
}
