import { describe, expect, it } from 'vitest'
import { readPreference, resolveTheme } from './theme'

describe('theme', () => {
  it('defaults to dark (the Main Quest look) and ignores junk', () => {
    expect(readPreference(undefined)).toBe('dark')
    expect(readPreference({ getItem: () => null })).toBe('dark')
    expect(readPreference({ getItem: () => 'purple' })).toBe('dark')
    expect(readPreference({ getItem: () => 'system' })).toBe('system')
    expect(readPreference({ getItem: () => 'light' })).toBe('light')
    expect(readPreference({ getItem: () => { throw new Error('blocked') } })).toBe('dark')
  })
  it('resolves system against the OS setting', () => {
    expect(resolveTheme('system', true)).toBe('dark')
    expect(resolveTheme('system', false)).toBe('light')
    expect(resolveTheme('light', true)).toBe('light')
  })
})
