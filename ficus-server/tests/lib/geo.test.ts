import { describe, it, expect } from 'vitest'
import { haversineKm } from '../../src/lib/geo'

describe('haversineKm', () => {
  it('same point = 0', () => {
    expect(haversineKm(31.23, 121.47, 31.23, 121.47)).toBe(0)
  })
  it('1 degree longitude at equator ≈ 111km', () => {
    const d = haversineKm(0, 0, 0, 1)
    expect(d).toBeGreaterThan(100)
    expect(d).toBeLessThan(120)
  })
  it('Shanghai→Beijing ≈ 1067km', () => {
    const d = haversineKm(31.23, 121.47, 39.9, 116.4)
    expect(d).toBeGreaterThan(1000)
    expect(d).toBeLessThan(1150)
  })
})
