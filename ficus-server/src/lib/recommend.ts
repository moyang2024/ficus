import type { Shop } from '../types'
import { haversineKm } from './geo'

export interface RecommendContext {
  userLat: number
  userLng: number
  budget: number
  preferredCuisines: string[]
  avoidCuisines: string[]
  blacklistShopIds: number[]
  maxDistanceKm?: number
}

const clamp01 = (n: number) => Math.max(0, Math.min(1, n))

export function scoreShop(shop: Shop, ctx: RecommendContext): number {
  const maxDist = ctx.maxDistanceKm ?? 3
  const distKm = haversineKm(ctx.userLat, ctx.userLng, shop.lat, shop.lng)
  const distanceScore = clamp01(1 - distKm / maxDist)

  const preferenceScore = ctx.preferredCuisines.length === 0
    ? 0.5
    : ctx.preferredCuisines.includes(shop.cuisine) ? 1 : 0.3

  const ratingScore = clamp01(shop.rating / 5)

  const priceScore = ctx.budget > 0
    ? clamp01(1 - Math.abs(shop.avg_price - ctx.budget) / ctx.budget)
    : 0.5

  return 0.30 * distanceScore + 0.35 * preferenceScore + 0.25 * ratingScore + 0.10 * priceScore
}

export function recommend(shops: Shop[], ctx: RecommendContext): Shop | null {
  const maxDist = ctx.maxDistanceKm ?? 3
  const filtered = shops.filter((s) => {
    if (ctx.blacklistShopIds.includes(s.id)) return false
    if (ctx.avoidCuisines.includes(s.cuisine)) return false
    if (s.avg_price > ctx.budget) return false
    const d = haversineKm(ctx.userLat, ctx.userLng, s.lat, s.lng)
    return d <= maxDist
  })
  if (filtered.length === 0) return null

  const scored = filtered
    .map((shop) => ({ shop, score: scoreShop(shop, ctx) }))
    .sort((a, b) => b.score - a.score)

  const pool = scored.slice(0, 5)
  return pool[Math.floor(Math.random() * pool.length)].shop
}
