import { Router } from 'express'
import { getDb } from '../db/connection'
import { TTLCache } from '../cache'
import { haversineKm } from '../lib/geo'
import { recommend, scoreShop } from '../lib/recommend'
import { deriveAvoidCuisines } from '../lib/diet'
import type { Shop, Preference } from '../types'
import type { AuthedRequest } from '../middleware/auth'

export const shopsRouter = Router()

// 种子餐厅运行期不变，缓存原始列表 60s，避免重复 SELECT + JSON.parse。
// 注意：/recommend 故意不缓存（换一批需每次随机）；/list 不缓存（含可变的 favorited 标记）。
const shopsCache = new TTLCache<Shop[]>(60000)

export function rowToShop(row: any): Shop {
  return {
    ...row,
    health_tags: JSON.parse(row.health_tags || '[]'),
    signature_dishes: JSON.parse(row.signature_dishes || '[]'),
    featured_tags: JSON.parse(row.featured_tags || '[]'),
  }
}

function getUserPref(userId: number): Preference {
  const row = getDb().prepare('SELECT * FROM preferences WHERE user_id = ?').get(userId) as Preference | undefined
  return row ?? { user_id: userId, avoid_ingredients: [], preferred_cuisines: [], budget: 50 }
}

function getBlacklistIds(userId: number): number[] {
  const rows = getDb().prepare('SELECT shop_id FROM user_blacklist WHERE user_id = ?').all(userId) as { shop_id: number }[]
  return rows.map((r) => r.shop_id)
}

function getFavoriteIds(userId: number): Set<number> {
  const rows = getDb().prepare('SELECT shop_id FROM user_favorites WHERE user_id = ?').all(userId) as { shop_id: number }[]
  return new Set(rows.map((r) => r.shop_id))
}

function allShops(): Shop[] {
  const cached = shopsCache.get('all')
  if (cached) return cached
  const shops = (getDb().prepare('SELECT * FROM shops').all() as any[]).map(rowToShop)
  shopsCache.set('all', shops)
  return shops
}

function round2(n: number) {
  return Math.round(n * 100) / 100
}

/** GET /api/shops/recommend?lat&lng&meal&cuisine&max_price&only_favorite&exclude_blacklist */
shopsRouter.get('/recommend', (req: AuthedRequest, res) => {
  const lat = Number(req.query.lat)
  const lng = Number(req.query.lng)
  const cuisine = (req.query.cuisine as string) || ''
  const maxPrice = req.query.max_price ? Number(req.query.max_price) : 0
  const onlyFavorite = req.query.only_favorite === '1'
  const excludeBlacklist = req.query.exclude_blacklist !== '0' // 默认排除

  const pref = getUserPref(req.user!.id)
  const favIds = getFavoriteIds(req.user!.id)
  const blIds = excludeBlacklist ? getBlacklistIds(req.user!.id) : []

  // 先按「单菜系 / 仅收藏」预过滤（recommend() 内不包含这两类规则）
  let shops = allShops()
  if (cuisine) shops = shops.filter((s) => s.cuisine === cuisine)
  if (onlyFavorite) shops = shops.filter((s) => favIds.has(s.id))

  const ctx = {
    userLat: lat,
    userLng: lng,
    budget: maxPrice || pref.budget,
    preferredCuisines: pref.preferred_cuisines,
    avoidCuisines: deriveAvoidCuisines(pref.avoid_ingredients),
    blacklistShopIds: blIds,
  }
  const shop = recommend(shops, ctx)
  res.json({ ok: true, shop: shop ?? null })
})

/** GET /api/shops?lat&lng&sort&cuisine&max_price&health&max_distance&keyword&only_favorite */
shopsRouter.get('/', (req: AuthedRequest, res) => {
  const lat = Number(req.query.lat)
  const lng = Number(req.query.lng)
  const sort = (req.query.sort as string) || 'recommend'
  const favIds = getFavoriteIds(req.user!.id)
  const pref = getUserPref(req.user!.id)

  let shops = allShops().map((s) => ({
    ...s,
    distanceKm: round2(haversineKm(lat, lng, s.lat, s.lng)),
    favorited: favIds.has(s.id),
  }))

  const cuisine = req.query.cuisine as string | undefined
  if (cuisine) shops = shops.filter((s) => s.cuisine === cuisine)

  const maxPrice = req.query.max_price ? Number(req.query.max_price) : undefined
  if (maxPrice) shops = shops.filter((s) => s.avg_price <= maxPrice)

  const health = req.query.health as string | undefined
  if (health) shops = shops.filter((s) => s.health_tags.includes(health))

  const maxDistance = req.query.max_distance ? Number(req.query.max_distance) : undefined
  if (maxDistance) shops = shops.filter((s) => s.distanceKm <= maxDistance)

  const keyword = req.query.keyword as string | undefined
  if (keyword) shops = shops.filter((s) => s.name.includes(keyword))

  if (req.query.only_favorite === '1') shops = shops.filter((s) => s.favorited)

  const ctx = {
    userLat: lat,
    userLng: lng,
    budget: pref.budget,
    preferredCuisines: pref.preferred_cuisines,
    avoidCuisines: [],
    blacklistShopIds: [],
  }
  if (sort === 'distance') shops.sort((a, b) => a.distanceKm - b.distanceKm)
  else if (sort === 'rating') shops.sort((a, b) => b.rating - a.rating)
  else if (sort === 'price') shops.sort((a, b) => a.avg_price - b.avg_price)
  else shops.sort((a, b) => scoreShop(b, ctx) - scoreShop(a, ctx))

  res.json({ ok: true, shops })
})

/** GET /api/shops/:id */
shopsRouter.get('/:id', (req: AuthedRequest, res) => {
  const row = getDb().prepare('SELECT * FROM shops WHERE id = ?').get(Number(req.params.id))
  if (!row) return res.status(404).json({ ok: false, code: 'NOT_FOUND', msg: '餐厅不存在' })
  const shop = rowToShop(row)
  const favIds = getFavoriteIds(req.user!.id)
  const blIds = new Set(getBlacklistIds(req.user!.id))
  res.json({
    ok: true,
    shop: { ...shop, favorited: favIds.has(shop.id), blacklisted: blIds.has(shop.id) },
  })
})
