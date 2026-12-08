import { useCallback, useEffect, useState } from 'react'
import { readPreference, resolveTheme, THEME_KEY, type ThemePreference } from './theme'

const media = () => window.matchMedia('(prefers-color-scheme: dark)')

/** Light / dark / system theme, saved per browser. index.html applies it before first paint. */
export function useTheme() {
  const [preference, setPreferenceState] = useState<ThemePreference>(() => readPreference(window.localStorage))

  useEffect(() => {
    const apply = () => document.documentElement.classList.toggle('dark', resolveTheme(preference, media().matches) === 'dark')
    apply()
    if (preference !== 'system') return
    const mq = media()
    mq.addEventListener('change', apply) // follow the OS while on "system"
    return () => mq.removeEventListener('change', apply)
  }, [preference])

  const setPreference = useCallback((next: ThemePreference) => {
    setPreferenceState(next)
    try {
      if (next === 'system') window.localStorage.removeItem(THEME_KEY)
      else window.localStorage.setItem(THEME_KEY, next)
    } catch {
      /* storage blocked: the choice still applies for this visit */
    }
  }, [])

  return { preference, setPreference }
}
