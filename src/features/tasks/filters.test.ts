import { describe, expect, it } from 'vitest'
import type { Task } from '../../types/task'
import { filtersFromSearch, filtersToSearch, isFiltering, matchesFilters, NO_FILTERS } from './filters'

const today = '2026-12-08'
const task = (over: Partial<Task>): Task => ({
  id: 'x', title: 'Task', description: null, status: 'todo', priority: 'normal', due_date: null,
  position: 1, user_id: 'u', created_at: '', updated_at: '', label_ids: [], assignee_ids: [], ...over,
})

describe('matchesFilters', () => {
  it('matches everything with no filters', () => {
    expect(matchesFilters(task({}), NO_FILTERS, today)).toBe(true)
    expect(isFiltering(NO_FILTERS)).toBe(false)
  })
  it('searches title and description, any case and accents, all words', () => {
    const t = task({ title: 'Café menu', description: 'Update PRICES for winter' })
    const f = (query: string) => matchesFilters(t, { ...NO_FILTERS, query }, today)
    expect(f('cafe')).toBe(true)
    expect(f('prices WINTER')).toBe(true)
    expect(f('menu summer')).toBe(false)
    expect(f('   ')).toBe(true)
  })
  it('filters by any of the chosen priorities', () => {
    const f = { ...NO_FILTERS, priorities: ['high' as const, 'low' as const] }
    expect(matchesFilters(task({ priority: 'high' }), f, today)).toBe(true)
    expect(matchesFilters(task({ priority: 'normal' }), f, today)).toBe(false)
  })
  it('filters by due date', () => {
    const due = (d: 'overdue' | 'week' | 'none', over: Partial<Task>) => matchesFilters(task(over), { ...NO_FILTERS, due: d }, today)
    expect(due('overdue', { due_date: '2026-12-07' })).toBe(true)
    expect(due('overdue', { due_date: '2026-12-07', status: 'done' })).toBe(false) // finished work is never overdue
    expect(due('overdue', { due_date: '2026-12-08' })).toBe(false)
    expect(due('week', { due_date: '2026-12-15' })).toBe(true)
    expect(due('week', { due_date: '2026-12-16' })).toBe(false)
    expect(due('week', { due_date: '2026-12-07' })).toBe(false)
    expect(due('none', { due_date: null })).toBe(true)
    expect(due('none', { due_date: '2026-12-09' })).toBe(false)
  })
})

describe('label filter', () => {
  it('matches tasks with any of the chosen assignees', () => {
    const f = { ...NO_FILTERS, assignees: ['m1', 'm2'] }
    expect(matchesFilters(task({ assignee_ids: ['m2'] }), f, today)).toBe(true)
    expect(matchesFilters(task({ assignee_ids: ['m3'] }), f, today)).toBe(false)
    expect(matchesFilters(task({ assignee_ids: [] }), f, today)).toBe(false)
  })

  it('round-trips assignees through the URL and drops malformed ids', () => {
    const id = '0b5f6f7e-1a2b-4c3d-8e9f-0123456789ab'
    expect(filtersFromSearch(filtersToSearch({ ...NO_FILTERS, assignees: [id] })).assignees).toEqual([id])
    expect(filtersFromSearch('?assignees=bad,' + id).assignees).toEqual([id])
  })

  it('matches tasks with any of the chosen labels', () => {
    const f = { ...NO_FILTERS, labels: ['l1', 'l2'] }
    expect(matchesFilters(task({ label_ids: ['l2', 'l9'] }), f, today)).toBe(true)
    expect(matchesFilters(task({ label_ids: ['l9'] }), f, today)).toBe(false)
    expect(matchesFilters(task({ label_ids: [] }), f, today)).toBe(false)
    expect(isFiltering(f)).toBe(true)
  })
})

describe('URL round trip', () => {
  it('serializes and parses, keeping other params', () => {
    const f = { query: 'api docs', priorities: ['low' as const, 'high' as const], due: 'week' as const, labels: [], assignees: [] }
    const search = filtersToSearch(f, '?tab=1')
    expect(search).toBe('?tab=1&q=api+docs&priority=low%2Chigh&due=week')
    expect(filtersFromSearch(search)).toEqual({ query: 'api docs', priorities: ['low', 'high'], due: 'week', labels: [], assignees: [] })
    const id = '11111111-2222-4333-8444-555555555555'
    expect(filtersFromSearch(filtersToSearch({ ...NO_FILTERS, labels: [id] })).labels).toEqual([id])
    expect(filtersToSearch(NO_FILTERS)).toBe('')
  })
  it('ignores junk values', () => {
    expect(filtersFromSearch('?priority=urgent,high,high&due=someday&labels=nope')).toEqual({ query: '', priorities: ['high'], due: null, labels: [], assignees: [] })
  })
})
