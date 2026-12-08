import { describe, expect, it } from 'vitest'
import { dueState, formatDueDate, todayIso } from './dates'
import { describeDataError } from './errors'
import { nextPosition, POSITION_STEP, tasksInColumn } from './position'
import { emptyDraft, isValidIsoDate, TITLE_MAX, validateDraft } from './validation'

describe('validateDraft', () => {
  it('requires a title and trims input', () => {
    expect(validateDraft({ ...emptyDraft(), title: '   ' })).toEqual({ ok: false, errors: { title: 'Give the task a title.' } })
    const r = validateDraft({ ...emptyDraft('in_review'), title: '  Ship it ', description: '  ' })
    expect(r).toEqual({
      ok: true,
      values: { title: 'Ship it', description: null, status: 'in_review', priority: 'normal', due_date: null },
    })
  })

  it('enforces the same limits as the database', () => {
    const r = validateDraft({ ...emptyDraft(), title: 'x'.repeat(TITLE_MAX + 1) })
    expect(r.ok).toBe(false)
  })

  it('rejects impossible dates and unknown enum values', () => {
    const r = validateDraft({ ...emptyDraft(), title: 'a', due_date: '2026-02-30', status: 'blocked' as never })
    expect(r.ok === false && Object.keys(r.errors).sort()).toEqual(['due_date', 'status'])
  })

  it('keeps optional fields', () => {
    const r = validateDraft({ title: 'a', description: 'b', status: 'done', priority: 'high', due_date: '2026-12-31' })
    expect(r.ok && r.values).toMatchObject({ description: 'b', priority: 'high', due_date: '2026-12-31' })
  })
})

describe('isValidIsoDate', () => {
  it.each([
    ['2026-12-08', true],
    ['2028-02-29', true],
    ['2026-02-29', false],
    ['12/08/2026', false],
  ])('%s -> %s', (v, ok) => expect(isValidIsoDate(v)).toBe(ok))
})

describe('due dates', () => {
  const today = '2026-12-08'
  it('classifies urgency', () => {
    expect(dueState('2026-12-07', today)).toBe('overdue')
    expect(dueState('2026-12-08', today)).toBe('today')
    expect(dueState('2026-12-10', today)).toBe('soon')
    expect(dueState('2026-12-11', today)).toBe('later')
    expect(dueState('2027-01-01', '2026-12-31')).toBe('soon') // across a year boundary
  })
  it('formats relative and short dates', () => {
    expect(formatDueDate('2026-12-08', today)).toBe('Today')
    expect(formatDueDate('2026-12-09', today)).toBe('Tomorrow')
    expect(formatDueDate('2026-12-07', today)).toBe('Yesterday')
    expect(formatDueDate('2026-12-20', today)).toBe('Dec 20')
    expect(formatDueDate('2027-01-20', today)).toBe('Jan 20, 2027')
  })
  it('uses the local calendar date', () => {
    expect(todayIso(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05')
  })
})

describe('positions', () => {
  const t = (status: string, position: number, created_at = '2026-01-01') => ({ status, position, created_at }) as never
  it('appends to the bottom of a column', () => {
    expect(nextPosition([], 'todo')).toBe(POSITION_STEP)
    expect(nextPosition([t('todo', 5), t('todo', 3000), t('done', 9999)], 'todo')).toBe(3000 + POSITION_STEP)
  })
  it('sorts a column by position, then creation time', () => {
    const list = [t('todo', 2, 'b'), t('done', 1), t('todo', 1, 'z'), t('todo', 2, 'a')]
    expect(tasksInColumn(list, 'todo').map((x: { created_at: string }) => x.created_at)).toEqual(['z', 'a', 'b'])
  })
})

describe('describeDataError', () => {
  it('maps common failures to actionable messages', () => {
    expect(describeDataError(new TypeError('Failed to fetch'))).toMatch(/connection/)
    expect(describeDataError({ code: '42501', message: 'new row violates row-level security policy' })).toMatch(/permission/)
    expect(describeDataError({ code: 'PGRST116', message: 'x' })).toMatch(/no longer exists/)
    expect(describeDataError({ code: '42P01', message: 'relation "public.tasks" does not exist' })).toMatch(/0001_tasks\.sql/)
  })
})
