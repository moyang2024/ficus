import { describe, it, expect } from 'vitest'
import { scoreShop, recommend } from '../../src/lib/recommend'
import type { Shop } from '../../src/types'

const baseShop = (over: Partial<Shop> = {}): Shop => ({
  id: 1, name: 'x', cuisine: '日料', rating: 5, avg_price: 50,
  lat: 0, lng: 0, address: '', business_hours: '',
  health_tags: [], signature_dishes: [], featured_tags: [],
  ...over,
})

const ctx = {
  userLat: 0, userLng: 0, budget: 50,
  preferredCuisines: ['日料'], avoidCuisines: [],
  blacklistShopIds: [], maxDistanceKm: 3,
}

describe('scoreShop', () => {
  it('perfect match → 1.0', () => {
    // 同坐标 dist=0 → distanceScore 1; preferred 命中 → 1; rating 5 → 1; exact budget → 1
    expect(scoreShop(baseShop(), ctx)).toBeCloseTo(1.0, 2)
  })
  it('partial match → 0.65', () => {
    // dist 0; preferred 空 → 0.5; rating 2.5 → 0.5; avg 75 vs budget 50 → 0.5
    const c = { ...ctx, preferredCuisines: [] }
    const s = baseShop({ rating: 2.5, avg_price: 75 })
    // 0.3*1 + 0.35*0.5 + 0.25*0.5 + 0.1*0.5 = 0.65
    expect(scoreShop(s, c)).toBeCloseTo(0.65, 2)
  })
})

describe('recommend filtering', () => {
  it('excludes blacklisted', () => {
    const shops = [baseShop({ id: 1 }), baseShop({ id: 2 })]
    const r = recommend(shops, { ...ctx, blacklistShopIds: [1] })
    expect(r?.id).toBe(2)
  })
  it('excludes avoid cuisines', () => {
    const shops = [baseShop({ id: 1, cuisine: '川菜' }), baseShop({ id: 2, cuisine: '日料' })]
    const r = recommend(shops, { ...ctx, avoidCuisines: ['川菜'] })
    expect(r?.id).toBe(2)
  })
  it('excludes over budget', () => {
    const shops = [baseShop({ id: 1, avg_price: 100 }), baseShop({ id: 2, avg_price: 40 })]
    const r = recommend(shops, ctx)
    expect(r?.id).toBe(2)
  })
  it('excludes too far', () => {
    // 同纬度经度差 0.1° ≈ 11km，超出 3km
    const shops = [baseShop({ id: 1, lng: 0.1 }), baseShop({ id: 2, lng: 0 })]
    const r = recommend(shops, ctx)
    expect(r?.id).toBe(2)
  })
  it('returns null when none match', () => {
    const shops = [baseShop({ id: 1, avg_price: 999 })]
    expect(recommend(shops, ctx)).toBeNull()
  })
})
