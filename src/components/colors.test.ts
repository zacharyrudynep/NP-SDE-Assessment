import { describe, expect, it } from 'vitest'
import { initials, nextColor } from './colors'

describe('initials', () => {
  it('uses the first and last word', () => {
    expect(initials('Maya Chen')).toBe('MC')
    expect(initials('  maya  ')).toBe('M')
    expect(initials('Ana María de la Cruz')).toBe('AC')
    expect(initials('')).toBe('?')
  })
})

describe('nextColor', () => {
  it('picks the first unused color, then cycles', () => {
    expect(nextColor([])).toBe('gold')
    expect(nextColor([{ color: 'gold' }, { color: 'rose' }])).toBe('ember')
    const all = (['gold', 'ember', 'rose', 'violet', 'sky', 'emerald', 'stone'] as const).map((color) => ({ color }))
    expect(nextColor(all)).toBe('gold')
  })
})
