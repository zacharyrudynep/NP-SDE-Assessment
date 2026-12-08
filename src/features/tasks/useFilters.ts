import { useCallback, useEffect, useState } from 'react'
import { filtersFromSearch, filtersToSearch, type TaskFilters } from './filters'

/** Board filters, mirrored into the URL so refresh and back/forward keep them. */
export function useFilters() {
  const [filters, setFilters] = useState<TaskFilters>(() => filtersFromSearch(window.location.search))

  useEffect(() => {
    const search = filtersToSearch(filters, window.location.search)
    if (search !== window.location.search) {
      window.history.replaceState(null, '', `${window.location.pathname}${search}${window.location.hash}`)
    }
  }, [filters])

  const update = useCallback((patch: Partial<TaskFilters>) => setFilters((f) => ({ ...f, ...patch })), [])
  return { filters, update, set: setFilters }
}
