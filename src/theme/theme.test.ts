import { describe, expect, it } from 'vitest'
import { readPreference, resolveTheme } from './theme'

describe('theme', () => {
  it('defaults to system and ignores junk', () => {
    expect(readPreference(undefined)).toBe('system')
    expect(readPreference({ getItem: () => 'purple' })).toBe('system')
    expect(readPreference({ getItem: () => 'dark' })).toBe('dark')
    expect(readPreference({ getItem: () => { throw new Error('blocked') } })).toBe('system')
  })
  it('resolves system against the OS setting', () => {
    expect(resolveTheme('system', true)).toBe('dark')
    expect(resolveTheme('system', false)).toBe('light')
    expect(resolveTheme('light', true)).toBe('light')
  })
})
