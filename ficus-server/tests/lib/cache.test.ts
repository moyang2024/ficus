import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { TTLCache } from '../../src/cache'

describe('TTLCache', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('set/get within TTL', () => {
    const c = new TTLCache<string>(1000)
    c.set('k', 'v')
    expect(c.get('k')).toBe('v')
  })
  it('returns undefined after expiry', () => {
    const c = new TTLCache<string>(1000)
    c.set('k', 'v')
    vi.advanceTimersByTime(1001)
    expect(c.get('k')).toBeUndefined()
  })
  it('has/delete', () => {
    const c = new TTLCache<string>(1000)
    c.set('k', 'v')
    expect(c.has('k')).toBe(true)
    c.delete('k')
    expect(c.has('k')).toBe(false)
  })
})
